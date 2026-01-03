//! Frost - Yield-Bearing NFT Marketplace for Casper Network 2.0
//!
//! A novel NFT marketplace where:
//! - Every NFT has an attached staking vault that earns rewards
//! - All auction bids are staked, losers earn rewards while waiting
//! - Idle marketplace capital is never idle - always productively staked

#![no_std]

extern crate alloc;

pub mod errors;
pub mod events;
pub mod frost_auction;
pub mod frost_marketplace;
pub mod frost_nft;
pub mod types;

pub use errors::*;
pub use events::*;
pub use frost_auction::FrostAuction;
pub use frost_marketplace::FrostMarketplace;
pub use frost_nft::FrostNft;
pub use types::*;
