//! FrostMarketplace - NFT listing and sales
//!
//! Handles listing NFTs for sale, buying, and fee distribution.
//! Works with FrostNft to transfer NFTs with their staking vaults.

use odra::casper_types::U512;
use odra::prelude::*;

use crate::errors::FrostError;
use crate::events::{Listed, ListingCancelled, Sold};
use crate::types::Listing;

#[odra::module]
pub struct FrostMarketplace {
    // Contract references
    nft_contract: Var<Address>,

    // Listings
    listing_counter: Var<u64>,
    listings: Mapping<u64, Listing>,
    token_to_listing: Mapping<u64, u64>,

    // Fees (basis points, 10000 = 100%)
    marketplace_fee_bps: Var<u64>,
    royalty_fee_bps: Var<u64>,
    treasury: Var<Address>,

    // Admin
    admin: Var<Address>,
    is_paused: Var<bool>,
}

#[odra::module]
impl FrostMarketplace {
    /// Initialize the marketplace
    #[odra(init)]
    pub fn init(&mut self, nft_contract: Address, treasury: Address, admin: Address) {
        self.nft_contract.set(nft_contract);
        self.treasury.set(treasury);
        self.admin.set(admin);
        self.marketplace_fee_bps.set(250); // 2.5%
        self.royalty_fee_bps.set(500); // 5%
        self.listing_counter.set(0);
        self.is_paused.set(false);
    }

    // ============ LISTING ============

    /// List an NFT for sale
    pub fn list(&mut self, token_id: u64, price: U512) -> u64 {
        self.require_not_paused();
        let caller = self.env().caller();

        if price == U512::zero() {
            self.env().revert(FrostError::InvalidAmount);
        }

        // Check not already listed (must check if listing is active, not just exists)
        if let Some(existing_id) = self.token_to_listing.get(&token_id) {
            if let Some(existing) = self.listings.get(&existing_id) {
                if existing.is_active {
                    self.env().revert(FrostError::AlreadyListed);
                }
            }
        }

        let listing_id = self.listing_counter.get_or_default();
        self.listing_counter.set(listing_id + 1);

        let listing = Listing {
            id: listing_id,
            token_id,
            seller: caller.clone(),
            price,
            created_at: self.env().get_block_time(),
            is_active: true,
        };

        self.listings.set(&listing_id, listing);
        self.token_to_listing.set(&token_id, listing_id);

        self.env().emit_event(Listed {
            listing_id,
            token_id,
            seller: caller,
            price,
        });

        listing_id
    }

    /// Cancel a listing
    pub fn cancel_listing(&mut self, listing_id: u64) {
        let caller = self.env().caller();

        let mut listing = self
            .listings
            .get(&listing_id)
            .unwrap_or_revert_with(&self.env(), FrostError::ListingNotFound);

        if listing.seller != caller {
            self.env().revert(FrostError::NotSeller);
        }
        if !listing.is_active {
            self.env().revert(FrostError::ListingNotActive);
        }

        listing.is_active = false;
        self.listings.set(&listing_id, listing.clone());

        // Remove token mapping
        // Note: Mapping doesn't have remove, so we just leave it
        // The is_active check prevents re-use

        self.env().emit_event(ListingCancelled {
            listing_id,
            token_id: listing.token_id,
        });
    }

    /// Buy a listed NFT
    #[odra(payable)]
    pub fn buy(&mut self, listing_id: u64) {
        self.require_not_paused();
        let caller = self.env().caller();
        let payment = self.env().attached_value();

        let mut listing = self
            .listings
            .get(&listing_id)
            .unwrap_or_revert_with(&self.env(), FrostError::ListingNotFound);

        if !listing.is_active {
            self.env().revert(FrostError::ListingNotActive);
        }
        if payment < listing.price {
            self.env().revert(FrostError::InsufficientPayment);
        }

        // Calculate fees
        let marketplace_fee_bps = self.marketplace_fee_bps.get_or_default();
        let royalty_fee_bps = self.royalty_fee_bps.get_or_default();

        let marketplace_fee =
            (listing.price * U512::from(marketplace_fee_bps)) / U512::from(10000u64);
        let royalty_fee = (listing.price * U512::from(royalty_fee_bps)) / U512::from(10000u64);
        let seller_proceeds = listing.price - marketplace_fee - royalty_fee;

        // Mark as sold
        listing.is_active = false;
        self.listings.set(&listing_id, listing.clone());

        // TODO: Transfer NFT with vault via FrostNft.transfer_with_vault
        // For now, emit event and trust frontend to verify

        // Distribute funds
        self.env()
            .transfer_tokens(&listing.seller, &seller_proceeds);

        let treasury = self
            .treasury
            .get()
            .unwrap_or_revert_with(&self.env(), FrostError::NotAdmin);
        self.env().transfer_tokens(&treasury, &marketplace_fee);
        self.env().transfer_tokens(&treasury, &royalty_fee);

        // Refund excess payment
        if payment > listing.price {
            let refund = payment - listing.price;
            self.env().transfer_tokens(&caller, &refund);
        }

        self.env().emit_event(Sold {
            listing_id,
            token_id: listing.token_id,
            seller: listing.seller,
            buyer: caller,
            price: listing.price,
            marketplace_fee,
            royalty_fee,
        });
    }

    // ============ VIEW FUNCTIONS ============

    pub fn get_listing(&self, listing_id: u64) -> Listing {
        self.listings
            .get(&listing_id)
            .unwrap_or_revert_with(&self.env(), FrostError::ListingNotFound)
    }

    pub fn get_listing_by_token(&self, token_id: u64) -> Option<Listing> {
        let listing_id = self.token_to_listing.get(&token_id)?;
        let listing = self.listings.get(&listing_id)?;
        if listing.is_active {
            Some(listing)
        } else {
            None
        }
    }

    pub fn get_marketplace_fee(&self) -> u64 {
        self.marketplace_fee_bps.get_or_default()
    }

    pub fn get_royalty_fee(&self) -> u64 {
        self.royalty_fee_bps.get_or_default()
    }

    // ============ ADMIN ============

    pub fn set_marketplace_fee(&mut self, fee_bps: u64) {
        self.require_admin();
        if fee_bps > 1000 {
            // Max 10%
            self.env().revert(FrostError::InvalidAmount);
        }
        self.marketplace_fee_bps.set(fee_bps);
    }

    pub fn set_royalty_fee(&mut self, fee_bps: u64) {
        self.require_admin();
        if fee_bps > 1000 {
            // Max 10%
            self.env().revert(FrostError::InvalidAmount);
        }
        self.royalty_fee_bps.set(fee_bps);
    }

    pub fn pause(&mut self) {
        self.require_admin();
        self.is_paused.set(true);
    }

    pub fn unpause(&mut self) {
        self.require_admin();
        self.is_paused.set(false);
    }

    fn require_admin(&self) {
        let admin = self
            .admin
            .get()
            .unwrap_or_revert_with(&self.env(), FrostError::NotAdmin);
        if self.env().caller() != admin {
            self.env().revert(FrostError::NotAdmin);
        }
    }

    fn require_not_paused(&self) {
        if self.is_paused.get_or_default() {
            self.env().revert(FrostError::ContractPaused);
        }
    }
}
