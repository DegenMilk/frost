//! Frost events (CEP-88 native events)

use odra::casper_types::U512;
use odra::prelude::*;

// ============ NFT EVENTS ============

/// Emitted when a new NFT is minted
#[odra::event]
pub struct NftMinted {
    pub token_id: u64,
    pub owner: Address,
    pub initial_stake: U512,
}

/// Emitted when CSPR is staked to an NFT vault
#[odra::event]
pub struct StakedToVault {
    pub token_id: u64,
    pub amount: U512,
    pub new_total: U512,
}

/// Emitted when CSPR is unstaked from an NFT vault
#[odra::event]
pub struct UnstakedFromVault {
    pub token_id: u64,
    pub amount: U512,
    pub remaining: U512,
}

/// Emitted when vault rewards are compounded
#[odra::event]
pub struct VaultCompounded {
    pub token_id: u64,
    pub rewards: U512,
    pub new_total: U512,
}

/// Emitted when an NFT is transferred (with vault)
#[odra::event]
pub struct NftTransferred {
    pub token_id: u64,
    pub from: Address,
    pub to: Address,
}

// ============ MARKETPLACE EVENTS ============

/// Emitted when an NFT is listed for sale
#[odra::event]
pub struct Listed {
    pub listing_id: u64,
    pub token_id: u64,
    pub seller: Address,
    pub price: U512,
}

/// Emitted when a listing is cancelled
#[odra::event]
pub struct ListingCancelled {
    pub listing_id: u64,
    pub token_id: u64,
}

/// Emitted when an NFT is sold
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

/// Emitted when an auction is created
#[odra::event]
pub struct AuctionCreated {
    pub auction_id: u64,
    pub token_id: u64,
    pub seller: Address,
    pub starting_price: U512,
    pub end_time: u64,
}

/// Emitted when a bid is placed
#[odra::event]
pub struct BidPlaced {
    pub auction_id: u64,
    pub bidder: Address,
    pub amount: U512,
    pub new_end_time: u64,
}

/// Emitted when an auction is settled
#[odra::event]
pub struct AuctionSettled {
    pub auction_id: u64,
    pub token_id: u64,
    pub winner: Option<Address>,
    pub winning_bid: U512,
    pub reserve_met: bool,
}

/// Emitted when a losing bid is claimed
#[odra::event]
pub struct BidClaimed {
    pub auction_id: u64,
    pub bidder: Address,
    pub bid_amount: U512,
    pub rewards: U512,
    pub withdrawal_id: u64,
}

/// Emitted when a withdrawal is claimed
#[odra::event]
pub struct WithdrawalClaimed {
    pub withdrawal_id: u64,
    pub user: Address,
    pub amount: U512,
}
