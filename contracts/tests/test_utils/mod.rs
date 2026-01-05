//! Test utilities and helpers for Frost protocol tests

use odra::casper_types::{PublicKey, SecretKey, U512};
use odra::host::{Deployer, HostEnv};
use odra::prelude::*;

use frost::frost_nft::{FrostNft, FrostNftHostRef, FrostNftInitArgs};
use frost::frost_marketplace::{FrostMarketplace, FrostMarketplaceHostRef, FrostMarketplaceInitArgs};
use frost::frost_auction::{FrostAuction, FrostAuctionHostRef, FrostAuctionInitArgs};

/// Constants for testing
pub const CSPR: u64 = 1_000_000_000; // 1 CSPR in motes (9 decimals)
pub const UNBONDING_PERIOD_MS: u64 = 14 * 60 * 60 * 1000; // 14 hours

/// Create a mock validator public key for testing
pub fn create_mock_validator_key() -> PublicKey {
    let secret_key = SecretKey::ed25519_from_bytes([1u8; 32]).unwrap();
    PublicKey::from(&secret_key)
}

/// Helper to convert U512 to u64 for easier assertions
pub fn to_u64(value: U512) -> u64 {
    value.as_u64()
}

/// Test environment with all deployed contracts
pub struct TestEnv {
    pub env: HostEnv,
    pub nft: FrostNftHostRef,
    pub marketplace: FrostMarketplaceHostRef,
    pub auction: FrostAuctionHostRef,
    pub admin: Address,
    pub treasury: Address,
    pub user1: Address,
    pub user2: Address,
    pub user3: Address,
}

/// Deploy all Frost contracts and link them
pub fn setup() -> TestEnv {
    let env = odra_test::env();

    let admin = env.get_account(0);
    let treasury = env.get_account(1);
    let user1 = env.get_account(2);
    let user2 = env.get_account(3);
    let user3 = env.get_account(4);

    let validator = create_mock_validator_key();

    // Deploy FrostNft
    let mut nft = FrostNft::deploy(
        &env,
        FrostNftInitArgs {
            validator: validator.clone(),
            admin,
        },
    );

    // Deploy FrostMarketplace
    let marketplace = FrostMarketplace::deploy(
        &env,
        FrostMarketplaceInitArgs {
            nft_contract: nft.address(),
            treasury,
            admin,
        },
    );

    // Deploy FrostAuction
    let auction = FrostAuction::deploy(
        &env,
        FrostAuctionInitArgs {
            nft_contract: nft.address(),
            validator,
            admin,
        },
    );

    // Link marketplace to NFT contract
    env.set_caller(admin);
    nft.set_marketplace(marketplace.address());

    TestEnv {
        env,
        nft,
        marketplace,
        auction,
        admin,
        treasury,
        user1,
        user2,
        user3,
    }
}

/// Setup environment with NFT contract only (for isolated NFT tests)
pub fn setup_nft_only() -> (HostEnv, FrostNftHostRef, Address, Address) {
    let env = odra_test::env();

    let admin = env.get_account(0);
    let user = env.get_account(1);
    let validator = create_mock_validator_key();

    let nft = FrostNft::deploy(
        &env,
        FrostNftInitArgs {
            validator,
            admin,
        },
    );

    (env, nft, admin, user)
}
