//! Quick test for auction settlement
//!
//! Creates a short auction with no bids to test settlement flow.
//!
//! Usage:
//!   cargo run --bin test_auction_settle --features livenet

use odra::casper_types::U512;
use odra::host::{HostRef, HostRefLoader};
use odra::prelude::*;

use frost::frost_auction::FrostAuction;
use frost::frost_nft::FrostNft;

const FROST_NFT_HASH: &str = "be81e52f9eea1ca8f4c5f62318d59c9c64a447a8d1c77b7dec36b842b34143fe";
const FROST_AUCTION_HASH: &str = "b7f520b6fe3511b9f44f2eac60d58e0583dc017c99f89192c2c717c245d1b2f7";

const CSPR: u64 = 1_000_000_000;

fn main() {
    println!("\n=== AUCTION SETTLEMENT TEST ===\n");

    let env = odra_casper_livenet_env::env();
    let caller = env.caller();

    let nft_address = Address::from_str(&format!("hash-{}", FROST_NFT_HASH)).unwrap();
    let auction_address = Address::from_str(&format!("hash-{}", FROST_AUCTION_HASH)).unwrap();

    let mut nft = FrostNft::load(&env, nft_address);
    let mut auction = FrostAuction::load(&env, auction_address);

    // Step 1: Mint NFT for auction
    println!("Step 1: Minting NFT...");
    env.set_gas(100_000_000_000u64);
    let token_id = nft.with_tokens(U512::from(50 * CSPR)).mint(
        caller.clone(),
        "ipfs://settle-test".to_string()
    );
    println!("  Minted token #{}\n", token_id);

    // Step 2: Create auction with 30 second duration (minimum practical)
    println!("Step 2: Creating 30-second auction (no bids = no extension)...");
    env.set_gas(100_000_000_000u64);
    let starting = U512::from(100 * CSPR);
    let reserve = U512::from(150 * CSPR);
    let duration = 30 * 1000; // 30 seconds

    let auction_id = auction.create_auction(token_id, starting, reserve, Some(duration));
    let auction_data = auction.get_auction(auction_id);
    println!("  Created auction #{}", auction_id);
    println!("  End time: {}\n", auction_data.end_time);

    // Step 3: Wait for auction to end
    println!("Step 3: Waiting 35 seconds for auction to end...");
    std::thread::sleep(std::time::Duration::from_secs(35));
    println!("  Done waiting.\n");

    // Step 4: Settle auction (should work since no bids = no extension)
    println!("Step 4: Settling auction (no bids, reserve not met)...");
    env.set_gas(200_000_000_000u64);

    match auction.try_settle_auction(auction_id) {
        Ok(_) => {
            let settled = auction.get_auction(auction_id);
            if settled.is_settled {
                println!("  ✅ AUCTION SETTLED SUCCESSFULLY!");
                println!("  Winner: {:?}", settled.highest_bidder);
                println!("  Final bid: {} CSPR", settled.highest_bid / U512::from(CSPR));
                println!("  Reserve met: {}", settled.highest_bid >= reserve);
            } else {
                println!("  ❌ Settlement returned Ok but auction not marked settled");
            }
        }
        Err(e) => {
            println!("  ❌ Settlement failed: {:?}", e);
        }
    }

    println!("\n=== TEST COMPLETE ===\n");
}
