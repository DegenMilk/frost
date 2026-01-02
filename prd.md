# Frost - Yield-Bearing NFT Marketplace
## Technical Specification & Claude Code Implementation Guide

**Target:** Casper Network 2.0 Testnet
**Framework:** Odra (Rust)
**NFT Standard:** CEP-78
**Track:** Main Track / NFT Track

---

## 1. What We're Building

A novel NFT marketplace where:
1. **Yield-Bearing NFTs** - Every NFT can have an attached staking vault that earns rewards
2. **Stake-to-Bid Auctions** - All bids are staked, losers earn rewards while waiting
3. **Royalty Staking** - Creator royalties auto-compound in staking vaults
4. **Zero-Gas Events** - Real-time marketplace activity via CEP-88 native events

**Core Innovation:** The first NFT marketplace where idle CSPR is never idle - all marketplace capital (bids, escrow, royalties) is productively staked.

---

## 2. MVP Scope (Build This Only)

| Feature | Include | Exclude |
|---------|---------|---------|
| Mint NFT with vault | ✅ | |
| Stake CSPR to NFT vault | ✅ | |
| List NFT for sale | ✅ | |
| Buy NFT (transfers vault) | ✅ | |
| Stake-to-bid auctions | ✅ | |
| Bid rewards for losers | ✅ | |
| Royalty collection | ✅ | Royalty staking (v2) |
| Single validator | ✅ | Multi-validator |
| CEP-78 NFT standard | ✅ | |
| CEP-88 native events | ✅ | |

**CRITICAL SIMPLIFICATION:**
For MVP, focus on core marketplace flow. Royalty staking is v2. Use single validator delegation.

---

## 3. Architecture Overview

```
┌─────────────────────────────────────────────────────────────────────┐
│                        FROST MARKETPLACE                             │
│                                                                      │
│  ┌────────────────┐   ┌────────────────┐   ┌────────────────┐       │
│  │   FROST NFT    │   │   MARKETPLACE  │   │    AUCTION     │       │
│  │   (CEP-78)     │   │                │   │                │       │
│  │                │   │  • list()      │   │  • create()    │       │
│  │  + Staking     │   │  • buy()       │   │  • bid()       │       │
│  │    Vault       │   │  • cancel()    │   │  • settle()    │       │
│  │                │   │  • royalties   │   │  • claim()     │       │
│  └───────┬────────┘   └───────┬────────┘   └───────┬────────┘       │
│          │                    │                    │                 │
│          └────────────────────┼────────────────────┘                 │
│                               │                                      │
│                               ▼                                      │
│                    ┌────────────────────┐                            │
│                    │   SYSTEM AUCTION   │                            │
│                    │   (Native Staking) │                            │
│                    │                    │                            │
│                    │  • delegate()      │                            │
│                    │  • undelegate()    │                            │
│                    │  • rewards         │                            │
│                    └────────────────────┘                            │
│                                                                      │
└─────────────────────────────────────────────────────────────────────┘
```

---

## 4. Data Structures

```rust
// types.rs
use odra::prelude::*;
use odra::casper_types::{U512, U256, PublicKey};

/// NFT with attached staking vault
#[odra::odra_type]
pub struct FrostNftData {
    pub token_id: u64,
    pub owner: Address,
    pub metadata_uri: String,
    pub vault: StakingVault,
    pub created_at: u64,
}

/// Staking vault attached to NFT
#[odra::odra_type]
pub struct StakingVault {
    pub staked_cspr: U512,          // Principal staked
    pub accumulated_rewards: U512,   // Rewards earned
    pub last_compound: u64,          // Last compound timestamp
    pub is_staked: bool,             // Is CSPR delegated
}

/// Marketplace listing
#[odra::odra_type]
pub struct Listing {
    pub id: u64,
    pub token_id: u64,
    pub seller: Address,
    pub price: U512,                 // Sale price (excludes vault)
    pub created_at: u64,
    pub is_active: bool,
}

/// Auction
#[odra::odra_type]
pub struct Auction {
    pub id: u64,
    pub token_id: u64,
    pub seller: Address,
    pub starting_price: U512,
    pub reserve_price: U512,         // Minimum to sell
    pub start_time: u64,
    pub end_time: u64,
    pub highest_bid: U512,
    pub highest_bidder: Option<Address>,
    pub is_settled: bool,
}

/// Stake-to-bid entry
#[odra::odra_type]
pub struct Bid {
    pub auction_id: u64,
    pub bidder: Address,
    pub amount: U512,
    pub staked_at: u64,
    pub accumulated_rewards: U512,
    pub is_active: bool,
}

/// Withdrawal request (for unstaking)
#[odra::odra_type]
pub struct WithdrawalRequest {
    pub id: u64,
    pub user: Address,
    pub amount: U512,
    pub request_time: u64,
    pub claimable_time: u64,        // +14 hours
    pub claimed: bool,
}
```

---

## 5. Frost NFT Contract (CEP-78 + Vaults)

```rust
// frost_nft.rs
use odra::{prelude::*, Var, Mapping, Address, SubModule};
use odra::casper_types::{U512, U256, PublicKey};
use odra_modules::cep78::Cep78;

#[odra::module]
pub struct FrostNft {
    // CEP-78 base
    cep78: SubModule<Cep78>,

    // Staking vaults per token
    vaults: Mapping<u64, StakingVault>,

    // Staking config
    validator: Var<PublicKey>,
    total_staked: Var<U512>,

    // Token counter
    next_token_id: Var<u64>,

    // Permissions
    marketplace: Var<Address>,      // Can transfer on sale
    admin: Var<Address>,
}

#[odra::module]
impl FrostNft {
    #[odra(init)]
    pub fn init(
        &mut self,
        collection_name: String,
        collection_symbol: String,
        validator: PublicKey,
        admin: Address,
    ) {
        // Initialize CEP-78 with transferable mode
        self.cep78.init(
            collection_name,
            collection_symbol,
            1_000_000,  // Max supply
            // CEP-78 modalities:
            // ownership_mode: Transferable (2)
            // nft_kind: Digital (1)
            // metadata_mutability: Mutable (1) - for evolution
        );

        self.validator.set(validator);
        self.admin.set(admin);
        self.next_token_id.set(0);
        self.total_staked.set(U512::zero());
    }

    // ============ MINTING ============

    /// Mint NFT with optional initial stake
    #[odra(payable)]
    pub fn mint(
        &mut self,
        to: Address,
        metadata_uri: String,
    ) -> u64 {
        let token_id = self.next_token_id.get_or_default();
        self.next_token_id.set(token_id + 1);

        let initial_stake = self.env().attached_value();

        // Mint CEP-78 token
        self.cep78.mint(to, metadata_uri.clone());

        // Create vault (optionally with initial stake)
        let vault = StakingVault {
            staked_cspr: initial_stake,
            accumulated_rewards: U512::zero(),
            last_compound: self.env().get_block_time(),
            is_staked: initial_stake > U512::zero(),
        };

        self.vaults.set(&token_id, vault);

        // Stake if CSPR attached
        if initial_stake > U512::zero() {
            self.delegate_to_validator(initial_stake);
            let total = self.total_staked.get_or_default() + initial_stake;
            self.total_staked.set(total);
        }

        self.env().emit_event(NftMinted {
            token_id,
            owner: to,
            initial_stake,
        });

        token_id
    }

    // ============ VAULT OPERATIONS ============

    /// Add CSPR to NFT's staking vault
    #[odra(payable)]
    pub fn stake_to_vault(&mut self, token_id: u64) -> U512 {
        let caller = self.env().caller();
        let amount = self.env().attached_value();

        require!(amount > U512::zero(), "Must send CSPR");

        // Verify ownership
        let owner = self.cep78.owner_of(token_id);
        require!(caller == owner, "Not owner");

        // Update vault
        let mut vault = self.vaults.get(&token_id).expect("Vault not found");
        vault.staked_cspr = vault.staked_cspr + amount;
        vault.is_staked = true;
        self.vaults.set(&token_id, vault);

        // Delegate
        self.delegate_to_validator(amount);
        let total = self.total_staked.get_or_default() + amount;
        self.total_staked.set(total);

        self.env().emit_event(StakedToVault {
            token_id,
            amount,
            new_total: vault.staked_cspr,
        });

        vault.staked_cspr
    }

    /// Request unstake from NFT vault (14h unbonding)
    pub fn unstake_from_vault(
        &mut self,
        token_id: u64,
        amount: U512,
    ) -> u64 {
        let caller = self.env().caller();

        // Verify ownership
        let owner = self.cep78.owner_of(token_id);
        require!(caller == owner, "Not owner");

        let mut vault = self.vaults.get(&token_id).expect("Vault not found");
        require!(vault.staked_cspr >= amount, "Insufficient vault balance");

        // Update vault
        vault.staked_cspr = vault.staked_cspr - amount;
        if vault.staked_cspr == U512::zero() {
            vault.is_staked = false;
        }
        self.vaults.set(&token_id, vault);

        // Undelegate
        self.undelegate_from_validator(amount);
        let total = self.total_staked.get_or_default() - amount;
        self.total_staked.set(total);

        // Create withdrawal request
        // (Withdrawal tracking handled by caller or separate module)

        self.env().emit_event(UnstakedFromVault {
            token_id,
            amount,
            remaining: vault.staked_cspr,
        });

        0 // Return withdrawal ID (simplified for MVP)
    }

    /// Compound rewards for an NFT vault
    pub fn compound_vault(&mut self, token_id: u64) -> U512 {
        let mut vault = self.vaults.get(&token_id).expect("Vault not found");

        if !vault.is_staked || vault.staked_cspr == U512::zero() {
            return U512::zero();
        }

        // Calculate share of total rewards
        let total_rewards = self.get_pending_rewards();
        let total_staked = self.total_staked.get_or_default();

        if total_staked == U512::zero() || total_rewards == U512::zero() {
            return U512::zero();
        }

        // Vault's share = (vault.staked_cspr / total_staked) * total_rewards
        let vault_rewards = (vault.staked_cspr * total_rewards) / total_staked;

        vault.accumulated_rewards = vault.accumulated_rewards + vault_rewards;
        vault.staked_cspr = vault.staked_cspr + vault_rewards;
        vault.last_compound = self.env().get_block_time();
        self.vaults.set(&token_id, vault.clone());

        self.env().emit_event(VaultCompounded {
            token_id,
            rewards: vault_rewards,
            new_total: vault.staked_cspr,
        });

        vault_rewards
    }

    // ============ VIEW FUNCTIONS ============

    pub fn get_vault(&self, token_id: u64) -> StakingVault {
        self.vaults.get(&token_id).expect("Vault not found")
    }

    pub fn get_vault_value(&self, token_id: u64) -> U512 {
        let vault = self.vaults.get(&token_id).expect("Vault not found");
        vault.staked_cspr + vault.accumulated_rewards
    }

    pub fn get_total_staked(&self) -> U512 {
        self.total_staked.get_or_default()
    }

    // ============ MARKETPLACE INTEGRATION ============

    /// Transfer NFT with vault (called by marketplace)
    pub fn transfer_with_vault(
        &mut self,
        token_id: u64,
        from: Address,
        to: Address,
    ) {
        // Only marketplace can call
        let marketplace = self.marketplace.get().expect("Marketplace not set");
        require!(self.env().caller() == marketplace, "Not marketplace");

        // Transfer NFT
        self.cep78.transfer(from, to, token_id);

        // Vault stays attached (staking position transfers with NFT)

        self.env().emit_event(NftTransferred {
            token_id,
            from,
            to,
        });
    }

    pub fn set_marketplace(&mut self, marketplace: Address) {
        self.require_admin();
        self.marketplace.set(marketplace);
    }

    // ============ STAKING INTERNALS ============

    fn delegate_to_validator(&self, amount: U512) {
        if amount == U512::zero() {
            return;
        }
        let validator = self.validator.get().expect("Validator not set");

        #[cfg(target_arch = "wasm32")]
        self.env().delegate(validator, amount);
    }

    fn undelegate_from_validator(&self, amount: U512) {
        if amount == U512::zero() {
            return;
        }
        let validator = self.validator.get().expect("Validator not set");

        #[cfg(target_arch = "wasm32")]
        self.env().undelegate(validator, amount);
    }

    fn get_pending_rewards(&self) -> U512 {
        let validator = self.validator.get().expect("Validator not set");

        #[cfg(target_arch = "wasm32")]
        {
            let current = self.env().delegated_amount(validator);
            let tracked = self.total_staked.get_or_default();
            if current > tracked {
                current - tracked
            } else {
                U512::zero()
            }
        }

        #[cfg(not(target_arch = "wasm32"))]
        U512::zero()
    }

    fn require_admin(&self) {
        let admin = self.admin.get().expect("Admin not set");
        require!(self.env().caller() == admin, "Not admin");
    }
}
```

---

## 6. Marketplace Contract

```rust
// frost_marketplace.rs
use odra::{prelude::*, Var, Mapping, Address};
use odra::casper_types::U512;

#[odra::module]
pub struct FrostMarketplace {
    // Contract references
    nft_contract: Var<Address>,

    // Listings
    listing_counter: Var<u64>,
    listings: Mapping<u64, Listing>,
    token_to_listing: Mapping<u64, u64>,  // token_id -> listing_id

    // Fees
    marketplace_fee_bps: Var<u64>,        // 250 = 2.5%
    royalty_fee_bps: Var<u64>,            // 500 = 5%
    treasury: Var<Address>,

    // Admin
    admin: Var<Address>,
    is_paused: Var<bool>,
}

const UNBONDING_PERIOD_MS: u64 = 14 * 60 * 60 * 1000; // 14 hours

#[odra::module]
impl FrostMarketplace {
    #[odra(init)]
    pub fn init(
        &mut self,
        nft_contract: Address,
        treasury: Address,
        admin: Address,
    ) {
        self.nft_contract.set(nft_contract);
        self.treasury.set(treasury);
        self.admin.set(admin);
        self.marketplace_fee_bps.set(250);  // 2.5%
        self.royalty_fee_bps.set(500);      // 5%
        self.listing_counter.set(0);
        self.is_paused.set(false);
    }

    // ============ LISTING ============

    /// List NFT for sale
    pub fn list(&mut self, token_id: u64, price: U512) -> u64 {
        self.require_not_paused();
        let caller = self.env().caller();

        require!(price > U512::zero(), "Price must be > 0");

        // Verify ownership (would need to call NFT contract)
        // For MVP: trust caller is owner after frontend verification

        let listing_id = self.listing_counter.get_or_default();
        self.listing_counter.set(listing_id + 1);

        let listing = Listing {
            id: listing_id,
            token_id,
            seller: caller,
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

    /// Cancel listing
    pub fn cancel_listing(&mut self, listing_id: u64) {
        let caller = self.env().caller();

        let mut listing = self.listings.get(&listing_id).expect("Listing not found");
        require!(listing.seller == caller, "Not seller");
        require!(listing.is_active, "Already cancelled");

        listing.is_active = false;
        self.listings.set(&listing_id, listing.clone());

        self.env().emit_event(ListingCancelled {
            listing_id,
            token_id: listing.token_id,
        });
    }

    /// Buy listed NFT
    #[odra(payable)]
    pub fn buy(&mut self, listing_id: u64) {
        self.require_not_paused();
        let caller = self.env().caller();
        let payment = self.env().attached_value();

        let mut listing = self.listings.get(&listing_id).expect("Listing not found");
        require!(listing.is_active, "Listing not active");
        require!(payment >= listing.price, "Insufficient payment");

        // Calculate fees
        let marketplace_fee_bps = self.marketplace_fee_bps.get_or_default();
        let royalty_fee_bps = self.royalty_fee_bps.get_or_default();

        let marketplace_fee = (listing.price * U512::from(marketplace_fee_bps)) / U512::from(10000u64);
        let royalty_fee = (listing.price * U512::from(royalty_fee_bps)) / U512::from(10000u64);
        let seller_proceeds = listing.price - marketplace_fee - royalty_fee;

        // Mark as sold
        listing.is_active = false;
        self.listings.set(&listing_id, listing.clone());

        // Transfer NFT with vault
        let nft = self.nft_contract.get().expect("NFT not set");
        // Call FrostNft.transfer_with_vault(token_id, listing.seller, caller)

        // Distribute funds
        self.env().transfer_tokens(&listing.seller, &seller_proceeds);

        let treasury = self.treasury.get().expect("Treasury not set");
        self.env().transfer_tokens(&treasury, &marketplace_fee);

        // For MVP: royalty to treasury (v2: creator address)
        self.env().transfer_tokens(&treasury, &royalty_fee);

        // Refund excess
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
        self.listings.get(&listing_id).expect("Listing not found")
    }

    pub fn get_listing_by_token(&self, token_id: u64) -> Option<Listing> {
        let listing_id = self.token_to_listing.get(&token_id)?;
        self.listings.get(&listing_id)
    }

    // ============ ADMIN ============

    pub fn set_marketplace_fee(&mut self, fee_bps: u64) {
        self.require_admin();
        require!(fee_bps <= 1000, "Fee too high"); // Max 10%
        self.marketplace_fee_bps.set(fee_bps);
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
        let admin = self.admin.get().expect("Admin not set");
        require!(self.env().caller() == admin, "Not admin");
    }

    fn require_not_paused(&self) {
        require!(!self.is_paused.get_or_default(), "Contract paused");
    }
}
```

---

## 7. Auction Contract (Stake-to-Bid)

```rust
// frost_auction.rs
use odra::{prelude::*, Var, Mapping, List, Address};
use odra::casper_types::{U512, PublicKey};

#[odra::module]
pub struct FrostAuction {
    // Contract references
    nft_contract: Var<Address>,

    // Staking
    validator: Var<PublicKey>,
    total_bid_staked: Var<U512>,

    // Auctions
    auction_counter: Var<u64>,
    auctions: Mapping<u64, Auction>,

    // Bids (auction_id -> list of bids)
    bids: Mapping<u64, Vec<Bid>>,
    user_bids: Mapping<Address, Vec<u64>>,  // user -> auction_ids

    // Withdrawals
    withdrawal_counter: Var<u64>,
    withdrawals: Mapping<u64, WithdrawalRequest>,

    // Config
    min_bid_increment_bps: Var<u64>,  // 500 = 5%
    auction_extension: Var<u64>,       // Extend if bid in last X ms

    // Admin
    admin: Var<Address>,
}

const UNBONDING_PERIOD_MS: u64 = 14 * 60 * 60 * 1000; // 14 hours
const DEFAULT_AUCTION_DURATION: u64 = 7 * 24 * 60 * 60 * 1000; // 7 days

#[odra::module]
impl FrostAuction {
    #[odra(init)]
    pub fn init(
        &mut self,
        nft_contract: Address,
        validator: PublicKey,
        admin: Address,
    ) {
        self.nft_contract.set(nft_contract);
        self.validator.set(validator);
        self.admin.set(admin);
        self.auction_counter.set(0);
        self.withdrawal_counter.set(0);
        self.total_bid_staked.set(U512::zero());
        self.min_bid_increment_bps.set(500);    // 5%
        self.auction_extension.set(15 * 60 * 1000); // 15 min
    }

    // ============ CREATE AUCTION ============

    pub fn create_auction(
        &mut self,
        token_id: u64,
        starting_price: U512,
        reserve_price: U512,
        duration_ms: Option<u64>,
    ) -> u64 {
        let caller = self.env().caller();
        let now = self.env().get_block_time();

        require!(starting_price > U512::zero(), "Starting price must be > 0");
        require!(reserve_price >= starting_price, "Reserve >= starting");

        let duration = duration_ms.unwrap_or(DEFAULT_AUCTION_DURATION);

        let auction_id = self.auction_counter.get_or_default();
        self.auction_counter.set(auction_id + 1);

        let auction = Auction {
            id: auction_id,
            token_id,
            seller: caller,
            starting_price,
            reserve_price,
            start_time: now,
            end_time: now + duration,
            highest_bid: U512::zero(),
            highest_bidder: None,
            is_settled: false,
        };

        self.auctions.set(&auction_id, auction);

        self.env().emit_event(AuctionCreated {
            auction_id,
            token_id,
            seller: caller,
            starting_price,
            end_time: now + duration,
        });

        auction_id
    }

    // ============ BIDDING ============

    /// Place a stake-to-bid (bid is staked and earns rewards)
    #[odra(payable)]
    pub fn place_bid(&mut self, auction_id: u64) {
        let caller = self.env().caller();
        let amount = self.env().attached_value();
        let now = self.env().get_block_time();

        require!(amount > U512::zero(), "Must send CSPR");

        let mut auction = self.auctions.get(&auction_id).expect("Auction not found");
        require!(!auction.is_settled, "Auction settled");
        require!(now < auction.end_time, "Auction ended");

        // Check minimum bid
        let min_increment_bps = self.min_bid_increment_bps.get_or_default();
        let min_bid = if auction.highest_bid == U512::zero() {
            auction.starting_price
        } else {
            auction.highest_bid + (auction.highest_bid * U512::from(min_increment_bps)) / U512::from(10000u64)
        };
        require!(amount >= min_bid, "Bid too low");

        // Stake the bid
        self.delegate_to_validator(amount);
        let total = self.total_bid_staked.get_or_default() + amount;
        self.total_bid_staked.set(total);

        // Create bid record
        let bid = Bid {
            auction_id,
            bidder: caller,
            amount,
            staked_at: now,
            accumulated_rewards: U512::zero(),
            is_active: true,
        };

        let mut auction_bids = self.bids.get(&auction_id).unwrap_or_default();
        auction_bids.push(bid);
        self.bids.set(&auction_id, auction_bids);

        // Track user's auctions
        let mut user_auctions = self.user_bids.get(&caller).unwrap_or_default();
        if !user_auctions.contains(&auction_id) {
            user_auctions.push(auction_id);
            self.user_bids.set(&caller, user_auctions);
        }

        // Update auction
        auction.highest_bid = amount;
        auction.highest_bidder = Some(caller);

        // Extend if bid in final minutes
        let extension_window = self.auction_extension.get_or_default();
        if now + extension_window > auction.end_time {
            auction.end_time = now + extension_window;
        }

        self.auctions.set(&auction_id, auction.clone());

        self.env().emit_event(BidPlaced {
            auction_id,
            bidder: caller,
            amount,
            new_end_time: auction.end_time,
        });
    }

    // ============ SETTLEMENT ============

    /// Settle auction after end time
    pub fn settle_auction(&mut self, auction_id: u64) {
        let now = self.env().get_block_time();

        let mut auction = self.auctions.get(&auction_id).expect("Auction not found");
        require!(!auction.is_settled, "Already settled");
        require!(now >= auction.end_time, "Auction not ended");

        auction.is_settled = true;
        self.auctions.set(&auction_id, auction.clone());

        let auction_bids = self.bids.get(&auction_id).unwrap_or_default();

        // Check if reserve met
        let reserve_met = auction.highest_bid >= auction.reserve_price;

        if reserve_met && auction.highest_bidder.is_some() {
            let winner = auction.highest_bidder.unwrap();

            // Transfer NFT to winner (via NFT contract)
            // FrostNft.transfer_with_vault(token_id, seller, winner)

            // Winner's bid goes to seller (after unstaking)
            // For MVP: queue withdrawal for seller

            self.env().emit_event(AuctionSettled {
                auction_id,
                token_id: auction.token_id,
                winner: Some(winner),
                winning_bid: auction.highest_bid,
                reserve_met: true,
            });
        } else {
            // Reserve not met - NFT returns to seller
            self.env().emit_event(AuctionSettled {
                auction_id,
                token_id: auction.token_id,
                winner: None,
                winning_bid: auction.highest_bid,
                reserve_met: false,
            });
        }

        // All losing bidders can now claim their bid + rewards
    }

    /// Claim losing bid + accumulated rewards
    pub fn claim_bid(&mut self, auction_id: u64) -> u64 {
        let caller = self.env().caller();

        let auction = self.auctions.get(&auction_id).expect("Auction not found");
        require!(auction.is_settled, "Auction not settled");

        // Find caller's bid
        let mut auction_bids = self.bids.get(&auction_id).unwrap_or_default();
        let mut bid_index = None;
        let mut bid_amount = U512::zero();

        for (i, bid) in auction_bids.iter().enumerate() {
            if bid.bidder == caller && bid.is_active {
                // Skip winner
                if Some(caller) == auction.highest_bidder {
                    continue;
                }
                bid_index = Some(i);
                bid_amount = bid.amount;
                break;
            }
        }

        require!(bid_index.is_some(), "No claimable bid");
        let idx = bid_index.unwrap();

        // Calculate rewards earned while staked
        let bid = &auction_bids[idx];
        let stake_duration = auction.end_time - bid.staked_at;
        let rewards = self.calculate_bid_rewards(bid.amount, stake_duration);

        // Mark bid as claimed
        auction_bids[idx].is_active = false;
        auction_bids[idx].accumulated_rewards = rewards;
        self.bids.set(&auction_id, auction_bids);

        // Queue withdrawal (unstake bid + rewards)
        let total_claim = bid_amount + rewards;
        let withdrawal_id = self.create_withdrawal(caller, total_claim);

        // Update total staked
        let total = self.total_bid_staked.get_or_default();
        self.total_bid_staked.set(total - bid_amount);

        self.env().emit_event(BidClaimed {
            auction_id,
            bidder: caller,
            bid_amount,
            rewards,
            withdrawal_id,
        });

        withdrawal_id
    }

    /// Claim withdrawal after unbonding
    pub fn claim_withdrawal(&mut self, withdrawal_id: u64) -> U512 {
        let caller = self.env().caller();
        let now = self.env().get_block_time();

        let mut withdrawal = self.withdrawals.get(&withdrawal_id)
            .expect("Withdrawal not found");

        require!(withdrawal.user == caller, "Not your withdrawal");
        require!(!withdrawal.claimed, "Already claimed");
        require!(now >= withdrawal.claimable_time, "Still unbonding");

        withdrawal.claimed = true;
        self.withdrawals.set(&withdrawal_id, withdrawal.clone());

        // Transfer CSPR
        self.env().transfer_tokens(&caller, &withdrawal.amount);

        self.env().emit_event(WithdrawalClaimed {
            withdrawal_id,
            user: caller,
            amount: withdrawal.amount,
        });

        withdrawal.amount
    }

    // ============ VIEW FUNCTIONS ============

    pub fn get_auction(&self, auction_id: u64) -> Auction {
        self.auctions.get(&auction_id).expect("Auction not found")
    }

    pub fn get_auction_bids(&self, auction_id: u64) -> Vec<Bid> {
        self.bids.get(&auction_id).unwrap_or_default()
    }

    pub fn get_user_bids(&self, user: Address) -> Vec<u64> {
        self.user_bids.get(&user).unwrap_or_default()
    }

    // ============ INTERNALS ============

    fn delegate_to_validator(&self, amount: U512) {
        if amount == U512::zero() {
            return;
        }
        let validator = self.validator.get().expect("Validator not set");

        #[cfg(target_arch = "wasm32")]
        self.env().delegate(validator, amount);
    }

    fn undelegate_from_validator(&self, amount: U512) {
        if amount == U512::zero() {
            return;
        }
        let validator = self.validator.get().expect("Validator not set");

        #[cfg(target_arch = "wasm32")]
        self.env().undelegate(validator, amount);
    }

    fn calculate_bid_rewards(&self, amount: U512, duration_ms: u64) -> U512 {
        // ~9% APY = 0.0247% per day = 0.00103% per hour
        // For simplicity: rewards = amount * duration_hours * 0.00001
        let duration_hours = duration_ms / (60 * 60 * 1000);
        (amount * U512::from(duration_hours)) / U512::from(100000u64)
    }

    fn create_withdrawal(&mut self, user: Address, amount: U512) -> u64 {
        let now = self.env().get_block_time();

        // Undelegate
        self.undelegate_from_validator(amount);

        let withdrawal_id = self.withdrawal_counter.get_or_default();
        self.withdrawal_counter.set(withdrawal_id + 1);

        let withdrawal = WithdrawalRequest {
            id: withdrawal_id,
            user,
            amount,
            request_time: now,
            claimable_time: now + UNBONDING_PERIOD_MS,
            claimed: false,
        };

        self.withdrawals.set(&withdrawal_id, withdrawal);

        withdrawal_id
    }
}
```

---

## 8. Events (CEP-88)

```rust
// events.rs
use odra::prelude::*;
use odra::casper_types::U512;

// ============ NFT EVENTS ============

#[odra::event]
pub struct NftMinted {
    pub token_id: u64,
    pub owner: Address,
    pub initial_stake: U512,
}

#[odra::event]
pub struct StakedToVault {
    pub token_id: u64,
    pub amount: U512,
    pub new_total: U512,
}

#[odra::event]
pub struct UnstakedFromVault {
    pub token_id: u64,
    pub amount: U512,
    pub remaining: U512,
}

#[odra::event]
pub struct VaultCompounded {
    pub token_id: u64,
    pub rewards: U512,
    pub new_total: U512,
}

#[odra::event]
pub struct NftTransferred {
    pub token_id: u64,
    pub from: Address,
    pub to: Address,
}

// ============ MARKETPLACE EVENTS ============

#[odra::event]
pub struct Listed {
    pub listing_id: u64,
    pub token_id: u64,
    pub seller: Address,
    pub price: U512,
}

#[odra::event]
pub struct ListingCancelled {
    pub listing_id: u64,
    pub token_id: u64,
}

#[odra::event]
pub struct Sold {
    pub listing_id: u64,
    pub token_id: u64,
    pub seller: Address,
    pub buyer: Address,
    pub price: U512,
    pub marketplace_fee: U512,
    pub royalty_fee: U512,
}

// ============ AUCTION EVENTS ============

#[odra::event]
pub struct AuctionCreated {
    pub auction_id: u64,
    pub token_id: u64,
    pub seller: Address,
    pub starting_price: U512,
    pub end_time: u64,
}

#[odra::event]
pub struct BidPlaced {
    pub auction_id: u64,
    pub bidder: Address,
    pub amount: U512,
    pub new_end_time: u64,
}

#[odra::event]
pub struct AuctionSettled {
    pub auction_id: u64,
    pub token_id: u64,
    pub winner: Option<Address>,
    pub winning_bid: U512,
    pub reserve_met: bool,
}

#[odra::event]
pub struct BidClaimed {
    pub auction_id: u64,
    pub bidder: Address,
    pub bid_amount: U512,
    pub rewards: U512,
    pub withdrawal_id: u64,
}

#[odra::event]
pub struct WithdrawalClaimed {
    pub withdrawal_id: u64,
    pub user: Address,
    pub amount: U512,
}
```

---

## 9. Error Definitions

```rust
// errors.rs
use odra::prelude::*;

#[odra::odra_error]
pub enum FrostError {
    // General
    NotOwner = 1,
    NotAdmin = 2,
    ContractPaused = 3,

    // NFT
    VaultNotFound = 10,
    InsufficientVaultBalance = 11,

    // Marketplace
    ListingNotFound = 20,
    ListingNotActive = 21,
    InsufficientPayment = 22,
    NotSeller = 23,

    // Auction
    AuctionNotFound = 30,
    AuctionEnded = 31,
    AuctionNotEnded = 32,
    AuctionSettled = 33,
    BidTooLow = 34,
    NoBidToClaim = 35,
    ReserveNotMet = 36,

    // Withdrawal
    WithdrawalNotFound = 40,
    WithdrawalNotReady = 41,
    AlreadyClaimed = 42,
    NotYourWithdrawal = 43,

    // Staking
    ValidatorNotSet = 50,
    StakingFailed = 51,
}
```

---

## 10. Test Scenarios

### NFT + Vault Tests

| Test | Input | Expected |
|------|-------|----------|
| Mint with stake | Mint + 100 CSPR | NFT created, vault has 100 CSPR |
| Mint without stake | Mint + 0 CSPR | NFT created, vault empty |
| Stake to vault | 50 CSPR to token | Vault increases to 150 CSPR |
| Unstake from vault | 30 CSPR from token | Vault decreases, withdrawal queued |
| Compound vault | After rewards | Vault CSPR increases |
| Transfer with vault | Sale | New owner gets NFT + vault |

### Marketplace Tests

| Test | Input | Expected |
|------|-------|----------|
| List NFT | Token + price | Listing created |
| Buy listed | Payment | NFT + vault transferred, fees distributed |
| Buy underpaid | Low payment | Revert |
| Cancel listing | By seller | Listing deactivated |

### Auction Tests

| Test | Input | Expected |
|------|-------|----------|
| Create auction | NFT + params | Auction created |
| Place bid | CSPR | Bid staked, auction updated |
| Outbid | Higher amount | New highest bid |
| Bid too low | Below minimum | Revert |
| Settle (reserve met) | After end | Winner gets NFT |
| Settle (reserve not met) | After end | NFT returns to seller |
| Claim losing bid | After settle | Bid + rewards queued |
| Claim withdrawal | After 14h | CSPR transferred |

---

## 11. Configuration

| Parameter | Value | Description |
|-----------|-------|-------------|
| `UNBONDING_PERIOD` | 14 hours | Casper protocol enforced |
| `marketplace_fee_bps` | 250 (2.5%) | Platform fee on sales |
| `royalty_fee_bps` | 500 (5%) | Creator royalty |
| `min_bid_increment_bps` | 500 (5%) | Minimum bid increase |
| `auction_extension` | 15 minutes | Extend if bid in final minutes |
| `DEFAULT_AUCTION_DURATION` | 7 days | Default auction length |

---

## 12. Frontend Integration

```typescript
// Mint NFT with initial stake
await frostNft.mint(
  ownerAddress,
  "ipfs://metadata-uri",
  { paymentAmount: csprToMotes(100) } // Stake 100 CSPR
);

// Stake to existing NFT vault
await frostNft.stake_to_vault(
  tokenId,
  { paymentAmount: csprToMotes(50) }
);

// List NFT for sale
await marketplace.list(tokenId, csprToMotes(1000));

// Buy NFT
await marketplace.buy(
  listingId,
  { paymentAmount: listing.price }
);

// Create auction
await auction.create_auction(
  tokenId,
  csprToMotes(500),  // Starting price
  csprToMotes(800),  // Reserve
  7 * 24 * 60 * 60 * 1000 // 7 days
);

// Place stake-to-bid
await auction.place_bid(
  auctionId,
  { paymentAmount: csprToMotes(600) }
);

// After auction ends - claim losing bid
const withdrawalId = await auction.claim_bid(auctionId);

// After 14h - claim CSPR + rewards
await auction.claim_withdrawal(withdrawalId);
```

---

## 13. Known Limitations (MVP)

| Limitation | Impact | Future Solution |
|------------|--------|-----------------|
| Single validator | Concentration risk | Multi-validator in v2 |
| No instant unstake | 14h wait for withdrawals | Buffer pool |
| Simple royalty | To treasury only | Creator addresses |
| No price oracle | Manual pricing | Integrate oracle |
| No bulk operations | One-by-one | Batch functions |

---

## 14. Build Order

1. **Types & Errors** - Data structures, error codes
2. **FrostNft** - CEP-78 + vault management
3. **FrostMarketplace** - Listings and sales
4. **FrostAuction** - Stake-to-bid system
5. **Events** - CEP-88 event definitions
6. **Integration tests** - Full flow tests
7. **Frontend** - Next.js UI

**Test each step before moving to next.**

---

## 15. Why "Frost"?

The name "Frost" represents:
1. **Frozen Assets Earning** - Your idle marketplace capital is "frozen" into staking
2. **Cool Economics** - Bidders earn even when they lose
3. **Ice-like Clarity** - Transparent on-chain events via CEP-88
4. **Thaw Connection** - Companion to Thaw liquid staking (same Casper innovation)
