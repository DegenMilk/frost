//! FrostAuction - Stake-to-bid auction system
//!
//! All bids are automatically staked and earn rewards while the auction runs.
//! Losing bidders get their bid back plus accumulated staking rewards.

use alloc::vec::Vec;
use odra::casper_types::{PublicKey, U512};
use odra::prelude::*;

use crate::errors::FrostError;
use crate::events::{AuctionCreated, AuctionSettled, BidClaimed, BidPlaced, WithdrawalClaimed};
use crate::types::{
    Auction, Bid, WithdrawalRequest, AUCTION_EXTENSION_MS, DEFAULT_AUCTION_DURATION_MS,
    UNBONDING_PERIOD_MS,
};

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

    // Bids per auction
    auction_bids: Mapping<u64, Vec<Bid>>,
    user_auctions: Mapping<Address, Vec<u64>>,

    // Withdrawals
    withdrawal_counter: Var<u64>,
    withdrawals: Mapping<u64, WithdrawalRequest>,

    // Config
    min_bid_increment_bps: Var<u64>,

    // Admin
    admin: Var<Address>,
}

#[odra::module]
impl FrostAuction {
    /// Initialize the auction contract
    #[odra(init)]
    pub fn init(&mut self, nft_contract: Address, validator: PublicKey, admin: Address) {
        self.nft_contract.set(nft_contract);
        self.validator.set(validator);
        self.admin.set(admin);
        self.auction_counter.set(0);
        self.withdrawal_counter.set(0);
        self.total_bid_staked.set(U512::zero());
        self.min_bid_increment_bps.set(500); // 5%
    }

    // ============ CREATE AUCTION ============

    /// Create a new auction for an NFT
    pub fn create_auction(
        &mut self,
        token_id: u64,
        starting_price: U512,
        reserve_price: U512,
        duration_ms: Option<u64>,
    ) -> u64 {
        let caller = self.env().caller();
        let now = self.env().get_block_time();

        if starting_price == U512::zero() {
            self.env().revert(FrostError::InvalidAmount);
        }
        if reserve_price < starting_price {
            self.env().revert(FrostError::InvalidAmount);
        }

        let duration = duration_ms.unwrap_or(DEFAULT_AUCTION_DURATION_MS);

        let auction_id = self.auction_counter.get_or_default();
        self.auction_counter.set(auction_id + 1);

        let auction = Auction {
            id: auction_id,
            token_id,
            seller: caller.clone(),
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

        if amount == U512::zero() {
            self.env().revert(FrostError::InvalidAmount);
        }

        let mut auction = self
            .auctions
            .get(&auction_id)
            .unwrap_or_revert_with(&self.env(), FrostError::AuctionNotFound);

        if auction.is_settled {
            self.env().revert(FrostError::AuctionAlreadySettled);
        }
        if now >= auction.end_time {
            self.env().revert(FrostError::AuctionEnded);
        }

        // Check minimum bid
        let min_increment_bps = self.min_bid_increment_bps.get_or_default();
        let min_bid = if auction.highest_bid == U512::zero() {
            auction.starting_price
        } else {
            auction.highest_bid
                + (auction.highest_bid * U512::from(min_increment_bps)) / U512::from(10000u64)
        };

        if amount < min_bid {
            self.env().revert(FrostError::BidTooLow);
        }

        // Stake the bid
        self.delegate_to_validator(amount);
        let total = self.total_bid_staked.get_or_default() + amount;
        self.total_bid_staked.set(total);

        // Create bid record
        let bid = Bid {
            auction_id,
            bidder: caller.clone(),
            amount,
            staked_at: now,
            accumulated_rewards: U512::zero(),
            is_active: true,
        };

        let mut bids = self.auction_bids.get(&auction_id).unwrap_or_default();
        bids.push(bid);
        self.auction_bids.set(&auction_id, bids);

        // Track user's auctions
        let mut user_auctions = self.user_auctions.get(&caller).unwrap_or_default();
        if !user_auctions.contains(&auction_id) {
            user_auctions.push(auction_id);
            self.user_auctions.set(&caller, user_auctions);
        }

        // Update auction
        auction.highest_bid = amount;
        auction.highest_bidder = Some(caller.clone());

        // Extend if bid in final minutes
        if now + AUCTION_EXTENSION_MS > auction.end_time {
            auction.end_time = now + AUCTION_EXTENSION_MS;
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

        let mut auction = self
            .auctions
            .get(&auction_id)
            .unwrap_or_revert_with(&self.env(), FrostError::AuctionNotFound);

        if auction.is_settled {
            self.env().revert(FrostError::AuctionAlreadySettled);
        }
        if now < auction.end_time {
            self.env().revert(FrostError::AuctionStillActive);
        }

        auction.is_settled = true;
        self.auctions.set(&auction_id, auction.clone());

        let reserve_met = auction.highest_bid >= auction.reserve_price;

        if reserve_met && auction.highest_bidder.is_some() {
            let winner = auction.highest_bidder.unwrap();

            // TODO: Transfer NFT to winner via FrostNft.transfer_with_vault
            // TODO: Queue seller's payment after winner's bid unstakes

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
    }

    /// Claim losing bid + accumulated rewards
    pub fn claim_bid(&mut self, auction_id: u64) -> u64 {
        let caller = self.env().caller();

        let auction = self
            .auctions
            .get(&auction_id)
            .unwrap_or_revert_with(&self.env(), FrostError::AuctionNotFound);

        if !auction.is_settled {
            self.env().revert(FrostError::AuctionStillActive);
        }

        // Find caller's bid
        let mut bids = self.auction_bids.get(&auction_id).unwrap_or_default();
        let mut bid_index: Option<usize> = None;
        let mut bid_amount = U512::zero();
        let mut stake_duration: u64 = 0;

        for (i, bid) in bids.iter().enumerate() {
            if bid.bidder == caller && bid.is_active {
                // Skip winner (their bid goes to seller)
                if Some(caller.clone()) == auction.highest_bidder
                    && bid.amount == auction.highest_bid
                {
                    continue;
                }
                bid_index = Some(i);
                bid_amount = bid.amount;
                stake_duration = auction.end_time - bid.staked_at;
                break;
            }
        }

        if bid_index.is_none() {
            self.env().revert(FrostError::NoBidToClaim);
        }

        let idx = bid_index.unwrap();

        // Calculate rewards earned while staked
        let rewards = self.calculate_bid_rewards(bid_amount, stake_duration);

        // Mark bid as claimed
        bids[idx].is_active = false;
        bids[idx].accumulated_rewards = rewards;
        self.auction_bids.set(&auction_id, bids);

        // Queue withdrawal (unstake bid + rewards)
        let total_claim = bid_amount + rewards;
        let withdrawal_id = self.create_withdrawal(caller.clone(), total_claim);

        // Update total staked
        let total = self.total_bid_staked.get_or_default();
        if total >= bid_amount {
            self.total_bid_staked.set(total - bid_amount);
        }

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

        let mut withdrawal = self
            .withdrawals
            .get(&withdrawal_id)
            .unwrap_or_revert_with(&self.env(), FrostError::WithdrawalNotFound);

        if withdrawal.user != caller {
            self.env().revert(FrostError::NotYourWithdrawal);
        }
        if withdrawal.claimed {
            self.env().revert(FrostError::AlreadyClaimed);
        }
        if now < withdrawal.claimable_time {
            self.env().revert(FrostError::WithdrawalNotReady);
        }

        withdrawal.claimed = true;
        self.withdrawals.set(&withdrawal_id, withdrawal.clone());

        // Transfer CSPR
        self.env()
            .transfer_tokens(&caller, &withdrawal.amount);

        self.env().emit_event(WithdrawalClaimed {
            withdrawal_id,
            user: caller,
            amount: withdrawal.amount,
        });

        withdrawal.amount
    }

    // ============ VIEW FUNCTIONS ============

    pub fn get_auction(&self, auction_id: u64) -> Auction {
        self.auctions
            .get(&auction_id)
            .unwrap_or_revert_with(&self.env(), FrostError::AuctionNotFound)
    }

    pub fn get_auction_bids(&self, auction_id: u64) -> Vec<Bid> {
        self.auction_bids.get(&auction_id).unwrap_or_default()
    }

    pub fn get_user_auctions(&self, user: Address) -> Vec<u64> {
        self.user_auctions.get(&user).unwrap_or_default()
    }

    pub fn get_withdrawal(&self, withdrawal_id: u64) -> WithdrawalRequest {
        self.withdrawals
            .get(&withdrawal_id)
            .unwrap_or_revert_with(&self.env(), FrostError::WithdrawalNotFound)
    }

    pub fn get_total_bid_staked(&self) -> U512 {
        self.total_bid_staked.get_or_default()
    }

    // ============ INTERNALS ============

    fn delegate_to_validator(&self, amount: U512) {
        if amount == U512::zero() {
            return;
        }
        let validator = self
            .validator
            .get()
            .unwrap_or_revert_with(&self.env(), FrostError::ValidatorNotSet);

        #[cfg(target_arch = "wasm32")]
        self.env().delegate(validator, amount);
    }

    fn undelegate_from_validator(&self, amount: U512) {
        if amount == U512::zero() {
            return;
        }
        let validator = self
            .validator
            .get()
            .unwrap_or_revert_with(&self.env(), FrostError::ValidatorNotSet);

        #[cfg(target_arch = "wasm32")]
        self.env().undelegate(validator, amount);
    }

    fn calculate_bid_rewards(&self, amount: U512, duration_ms: u64) -> U512 {
        // ~9% APY = ~0.00001% per hour (simplified)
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
