//! Frost shared types and data structures

use odra::casper_types::U512;
use odra::prelude::*;

/// Staking vault attached to an NFT
#[odra::odra_type]
pub struct StakingVault {
    /// Principal CSPR staked in this vault
    pub staked_cspr: U512,
    /// Accumulated rewards (not yet compounded)
    pub accumulated_rewards: U512,
    /// Timestamp of last compound operation
    pub last_compound: u64,
    /// Whether the vault has active delegation
    pub is_staked: bool,
}

impl Default for StakingVault {
    fn default() -> Self {
        Self {
            staked_cspr: U512::zero(),
            accumulated_rewards: U512::zero(),
            last_compound: 0,
            is_staked: false,
        }
    }
}

/// Marketplace listing for an NFT
#[odra::odra_type]
pub struct Listing {
    /// Unique listing ID
    pub id: u64,
    /// NFT token ID being listed
    pub token_id: u64,
    /// Seller's address
    pub seller: Address,
    /// Listing price in CSPR (excludes vault value)
    pub price: U512,
    /// When the listing was created
    pub created_at: u64,
    /// Whether the listing is still active
    pub is_active: bool,
}

/// Auction for an NFT
#[odra::odra_type]
pub struct Auction {
    /// Unique auction ID
    pub id: u64,
    /// NFT token ID being auctioned
    pub token_id: u64,
    /// Seller's address
    pub seller: Address,
    /// Starting price
    pub starting_price: U512,
    /// Reserve price (minimum to sell)
    pub reserve_price: U512,
    /// Auction start timestamp
    pub start_time: u64,
    /// Auction end timestamp
    pub end_time: u64,
    /// Current highest bid
    pub highest_bid: U512,
    /// Current highest bidder (None if no bids)
    pub highest_bidder: Option<Address>,
    /// Whether auction has been settled
    pub is_settled: bool,
}

/// Stake-to-bid entry
#[odra::odra_type]
pub struct Bid {
    /// Auction this bid is for
    pub auction_id: u64,
    /// Bidder's address
    pub bidder: Address,
    /// Bid amount in CSPR
    pub amount: U512,
    /// When the bid was staked
    pub staked_at: u64,
    /// Rewards accumulated while staked
    pub accumulated_rewards: U512,
    /// Whether bid is still active (not claimed)
    pub is_active: bool,
}

/// Withdrawal request for unstaking
#[odra::odra_type]
pub struct WithdrawalRequest {
    /// Unique withdrawal ID
    pub id: u64,
    /// User requesting withdrawal
    pub user: Address,
    /// Amount to withdraw
    pub amount: U512,
    /// When withdrawal was requested
    pub request_time: u64,
    /// When withdrawal becomes claimable (after 14h unbonding)
    pub claimable_time: u64,
    /// Whether withdrawal has been claimed
    pub claimed: bool,
}

/// Unbonding period in milliseconds (14 hours)
pub const UNBONDING_PERIOD_MS: u64 = 14 * 60 * 60 * 1000;

/// Default auction duration in milliseconds (7 days)
pub const DEFAULT_AUCTION_DURATION_MS: u64 = 7 * 24 * 60 * 60 * 1000;

/// Auction extension when bid in final minutes (15 minutes)
pub const AUCTION_EXTENSION_MS: u64 = 15 * 60 * 1000;
