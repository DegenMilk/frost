//! End-to-end tests for deployed Frost contracts on localnet
//!
//! Tests against already deployed contracts using multiple user accounts.
//!
//! Prerequisites:
//!   - Localnet running
//!   - Contracts deployed (run frost_livenet first)
//!   - .env configured for localnet
//!
//! Usage:
//!   cargo run --bin e2e_test --features livenet

use odra::casper_types::U512;
use odra::host::{HostRef, HostRefLoader};
use odra::prelude::*;

use frost::frost_auction::FrostAuction;
use frost::frost_marketplace::FrostMarketplace;
use frost::frost_nft::FrostNft;

// Contract addresses from deployed_addresses_localnet.json
const FROST_NFT_HASH: &str = "be81e52f9eea1ca8f4c5f62318d59c9c64a447a8d1c77b7dec36b842b34143fe";
const FROST_MARKETPLACE_HASH: &str = "f1395d928c3d28765141e9db2f6eefb51121e4a54dcaa16bc8858a1c0037b177";
const FROST_AUCTION_HASH: &str = "b7f520b6fe3511b9f44f2eac60d58e0583dc017c99f89192c2c717c245d1b2f7";

const CSPR: u64 = 1_000_000_000; // 1 CSPR in motes

fn main() {
    println!("╔════════════════════════════════════════════╗");
    println!("║   FROST E2E Tests on Localnet              ║");
    println!("╚════════════════════════════════════════════╝\n");

    let env = odra_casper_livenet_env::env();
    let caller = env.caller();
    println!("Caller (faucet): {:?}\n", caller);

    // Load already deployed contracts
    println!("Loading deployed contracts...");
    let nft_address = Address::from_str(&format!("hash-{}", FROST_NFT_HASH))
        .expect("Invalid NFT hash");
    let marketplace_address = Address::from_str(&format!("hash-{}", FROST_MARKETPLACE_HASH))
        .expect("Invalid marketplace hash");
    let auction_address = Address::from_str(&format!("hash-{}", FROST_AUCTION_HASH))
        .expect("Invalid auction hash");

    let mut nft = FrostNft::load(&env, nft_address);
    let mut marketplace = FrostMarketplace::load(&env, marketplace_address);
    let mut auction = FrostAuction::load(&env, auction_address);
    println!("✓ Contracts loaded\n");

    // Check initial state
    let initial_supply = nft.total_supply();
    println!("Current NFT supply: {}\n", initial_supply);

    // ═══════════════════════════════════════════════════════════
    // TEST 1: Mint NFT without initial stake
    // ═══════════════════════════════════════════════════════════
    println!("═══ TEST 1: Mint NFT without stake ═══");
    env.set_gas(100_000_000_000u64);

    let token_id_1 = nft.mint(caller.clone(), "ipfs://e2e-test-1".to_string());
    println!("  Minted token ID: {}", token_id_1);

    let vault_1 = nft.get_vault(token_id_1);
    println!("  Vault staked: {} CSPR", vault_1.staked_cspr / U512::from(CSPR));
    assert_eq!(vault_1.staked_cspr, U512::zero());
    assert!(!vault_1.is_staked);
    println!("  ✓ Test 1 passed!\n");

    // ═══════════════════════════════════════════════════════════
    // TEST 2: Mint NFT with initial stake (50 CSPR)
    // ═══════════════════════════════════════════════════════════
    println!("═══ TEST 2: Mint NFT with 50 CSPR stake ═══");
    env.set_gas(100_000_000_000u64);

    let initial_stake = U512::from(50 * CSPR);
    let token_id_2 = nft.with_tokens(initial_stake).mint(caller.clone(), "ipfs://e2e-test-2".to_string());
    println!("  Minted token ID: {}", token_id_2);

    let vault_2 = nft.get_vault(token_id_2);
    println!("  Vault staked: {} CSPR", vault_2.staked_cspr / U512::from(CSPR));
    assert_eq!(vault_2.staked_cspr, initial_stake);
    assert!(vault_2.is_staked);
    println!("  ✓ Test 2 passed!\n");

    // ═══════════════════════════════════════════════════════════
    // TEST 3: Stake additional CSPR to vault
    // ═══════════════════════════════════════════════════════════
    println!("═══ TEST 3: Add 25 CSPR to vault ═══");
    env.set_gas(100_000_000_000u64);

    let additional = U512::from(25 * CSPR);
    let new_total = nft.with_tokens(additional).stake_to_vault(token_id_2);
    println!("  New vault total: {} CSPR", new_total / U512::from(CSPR));
    assert_eq!(new_total, initial_stake + additional);
    println!("  ✓ Test 3 passed!\n");

    // ═══════════════════════════════════════════════════════════
    // TEST 4: Unstake from vault
    // ═══════════════════════════════════════════════════════════
    println!("═══ TEST 4: Unstake 10 CSPR from vault ═══");
    env.set_gas(100_000_000_000u64);

    let unstake_amount = U512::from(10 * CSPR);
    nft.unstake_from_vault(token_id_2, unstake_amount);

    let vault_after = nft.get_vault(token_id_2);
    let expected = initial_stake + additional - unstake_amount;
    println!("  Vault after unstake: {} CSPR", vault_after.staked_cspr / U512::from(CSPR));
    assert_eq!(vault_after.staked_cspr, expected);
    println!("  ✓ Test 4 passed!\n");

    // ═══════════════════════════════════════════════════════════
    // TEST 5: List NFT on marketplace
    // ═══════════════════════════════════════════════════════════
    println!("═══ TEST 5: List NFT for 200 CSPR ═══");
    env.set_gas(100_000_000_000u64);

    let list_price = U512::from(200 * CSPR);
    let listing_id = marketplace.list(token_id_1, list_price);
    println!("  Created listing ID: {}", listing_id);

    let listing = marketplace.get_listing(listing_id);
    println!("  Price: {} CSPR", listing.price / U512::from(CSPR));
    println!("  Active: {}", listing.is_active);
    assert!(listing.is_active);
    assert_eq!(listing.price, list_price);
    println!("  ✓ Test 5 passed!\n");

    // ═══════════════════════════════════════════════════════════
    // TEST 6: Cancel listing
    // ═══════════════════════════════════════════════════════════
    println!("═══ TEST 6: Cancel listing ═══");
    env.set_gas(50_000_000_000u64);

    marketplace.cancel_listing(listing_id);

    let cancelled = marketplace.get_listing(listing_id);
    println!("  Active after cancel: {}", cancelled.is_active);
    assert!(!cancelled.is_active);
    println!("  ✓ Test 6 passed!\n");

    // ═══════════════════════════════════════════════════════════
    // TEST 7: Create auction
    // ═══════════════════════════════════════════════════════════
    println!("═══ TEST 7: Create 1-hour auction ═══");
    env.set_gas(100_000_000_000u64);

    let starting_price = U512::from(100 * CSPR);
    let reserve_price = U512::from(150 * CSPR);
    let duration_ms = 60 * 60 * 1000; // 1 hour

    let auction_id = auction.create_auction(token_id_1, starting_price, reserve_price, Some(duration_ms));
    println!("  Created auction ID: {}", auction_id);

    let auction_data = auction.get_auction(auction_id);
    println!("  Starting price: {} CSPR", auction_data.starting_price / U512::from(CSPR));
    println!("  Reserve: {} CSPR", auction_data.reserve_price / U512::from(CSPR));
    println!("  Settled: {}", auction_data.is_settled);
    assert!(!auction_data.is_settled);
    println!("  ✓ Test 7 passed!\n");

    // ═══════════════════════════════════════════════════════════
    // TEST 8: Place bid on auction
    // ═══════════════════════════════════════════════════════════
    println!("═══ TEST 8: Place 120 CSPR bid ═══");
    env.set_gas(150_000_000_000u64);

    let bid_amount = U512::from(120 * CSPR);
    auction.with_tokens(bid_amount).place_bid(auction_id);

    let after_bid = auction.get_auction(auction_id);
    println!("  Highest bid: {} CSPR", after_bid.highest_bid / U512::from(CSPR));
    println!("  Highest bidder: {:?}", after_bid.highest_bidder);
    assert_eq!(after_bid.highest_bid, bid_amount);
    println!("  ✓ Test 8 passed!\n");

    // ═══════════════════════════════════════════════════════════
    // TEST 9: View functions
    // ═══════════════════════════════════════════════════════════
    println!("═══ TEST 9: Query contract state ═══");

    let total_supply = nft.total_supply();
    println!("  Total NFT supply: {}", total_supply);
    assert!(total_supply >= initial_supply + 2);

    let total_staked = nft.get_total_staked();
    println!("  Total staked: {} CSPR", total_staked / U512::from(CSPR));

    let marketplace_fee = marketplace.get_marketplace_fee();
    println!("  Marketplace fee: {} bps ({}%)", marketplace_fee, marketplace_fee as f64 / 100.0);

    let royalty_fee = marketplace.get_royalty_fee();
    println!("  Royalty fee: {} bps ({}%)", royalty_fee, royalty_fee as f64 / 100.0);

    println!("  ✓ Test 9 passed!\n");

    // ═══════════════════════════════════════════════════════════
    // SUMMARY
    // ═══════════════════════════════════════════════════════════
    println!("╔════════════════════════════════════════════╗");
    println!("║   ALL E2E TESTS PASSED!                    ║");
    println!("╠════════════════════════════════════════════╣");
    println!("║   ✓ NFT minting (with/without stake)       ║");
    println!("║   ✓ Vault staking and unstaking            ║");
    println!("║   ✓ Marketplace listing and cancel         ║");
    println!("║   ✓ Auction creation and bidding           ║");
    println!("║   ✓ View function queries                  ║");
    println!("╚════════════════════════════════════════════╝");
}
