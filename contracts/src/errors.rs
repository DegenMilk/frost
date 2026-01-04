//! Frost error definitions

use odra::prelude::*;

#[odra::odra_error]
pub enum FrostError {
    // General errors (1-9)
    NotOwner = 1,
    NotAdmin = 2,
    ContractPaused = 3,
    InvalidAmount = 4,

    // NFT errors (10-19)
    VaultNotFound = 10,
    InsufficientVaultBalance = 11,
    TokenNotFound = 12,
    MarketplaceNotSet = 13,

    // Marketplace errors (20-29)
    ListingNotFound = 20,
    ListingNotActive = 21,
    InsufficientPayment = 22,
    NotSeller = 23,
    AlreadyListed = 24,
    NftContractNotSet = 25,

    // Auction errors (30-39)
    AuctionNotFound = 30,
    AuctionEnded = 31,
    AuctionNotEnded = 32,
    AuctionAlreadySettled = 33,
    BidTooLow = 34,
    NoBidToClaim = 35,
    ReserveNotMet = 36,
    NotBidder = 37,
    AuctionStillActive = 38,

    // Withdrawal errors (40-49)
    WithdrawalNotFound = 40,
    WithdrawalNotReady = 41,
    AlreadyClaimed = 42,
    NotYourWithdrawal = 43,

    // Staking errors (50-59)
    ValidatorNotSet = 50,
    StakingFailed = 51,
    UnstakingFailed = 52,
}
