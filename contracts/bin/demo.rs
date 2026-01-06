//! Frost Demo Script
//!
//! Demonstrates the key features of the Frost yield-bearing NFT marketplace.
//! Run this after deploying contracts to localnet.
//!
//! Usage:
//!   cargo run --bin demo --features livenet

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

const CSPR: u64 = 1_000_000_000;

fn main() {
    println!("\n");
    println!("╔══════════════════════════════════════════════════════════════╗");
    println!("║                                                              ║");
    println!("║     ❄️  FROST - Yield-Bearing NFT Marketplace Demo  ❄️       ║");
    println!("║                                                              ║");
    println!("╚══════════════════════════════════════════════════════════════╝");
    println!("\n");

    let env = odra_casper_livenet_env::env();
    let caller = env.caller();

    // Load contracts
    let nft_address = Address::from_str(&format!("hash-{}", FROST_NFT_HASH)).unwrap();
    let marketplace_address = Address::from_str(&format!("hash-{}", FROST_MARKETPLACE_HASH)).unwrap();
    let auction_address = Address::from_str(&format!("hash-{}", FROST_AUCTION_HASH)).unwrap();

    let mut nft = FrostNft::load(&env, nft_address);
    let mut marketplace = FrostMarketplace::load(&env, marketplace_address);
    let mut auction = FrostAuction::load(&env, auction_address);

    // ═══════════════════════════════════════════════════════════════
    println!("📖 DEMO 1: Mint a Yield-Bearing NFT");
    println!("─────────────────────────────────────────────────────────────");
    println!("Every NFT in Frost has an attached staking vault.");
    println!("You can mint with an initial CSPR stake that starts earning rewards.\n");

    env.set_gas(100_000_000_000u64);
    let initial_stake = U512::from(100 * CSPR);
    let token_id = nft.with_tokens(initial_stake).mint(
        caller.clone(),
        "ipfs://QmDemo123/metadata.json".to_string()
    );

    let vault = nft.get_vault(token_id);
    println!("✅ Minted NFT #{}", token_id);
    println!("   Owner: {:?}", caller);
    println!("   Vault Balance: {} CSPR", vault.staked_cspr / U512::from(CSPR));
    println!("   Is Staked: {}", vault.is_staked);
    println!("\n");

    // ═══════════════════════════════════════════════════════════════
    println!("📖 DEMO 2: Add More Stake to Your NFT");
    println!("─────────────────────────────────────────────────────────────");
    println!("Owners can add more CSPR to their NFT's vault at any time.\n");

    env.set_gas(100_000_000_000u64);
    let additional = U512::from(50 * CSPR);
    let new_total = nft.with_tokens(additional).stake_to_vault(token_id);

    println!("✅ Added 50 CSPR to vault");
    println!("   New Vault Total: {} CSPR", new_total / U512::from(CSPR));
    println!("\n");

    // ═══════════════════════════════════════════════════════════════
    println!("📖 DEMO 3: List NFT on Marketplace");
    println!("─────────────────────────────────────────────────────────────");
    println!("When you list an NFT, buyers get BOTH the NFT AND its vault.\n");

    env.set_gas(100_000_000_000u64);
    let list_price = U512::from(500 * CSPR);
    let listing_id = marketplace.list(token_id, list_price);

    let listing = marketplace.get_listing(listing_id);
    println!("✅ Listed NFT #{} for sale", token_id);
    println!("   Listing ID: {}", listing_id);
    println!("   Price: {} CSPR", listing.price / U512::from(CSPR));
    println!("   + Vault Value: {} CSPR (included free!)", new_total / U512::from(CSPR));
    println!("   = Total Value: {} CSPR", (listing.price + new_total) / U512::from(CSPR));
    println!("\n");

    // Cancel for next demo
    env.set_gas(50_000_000_000u64);
    marketplace.cancel_listing(listing_id);
    println!("   (Cancelled listing for next demo)\n");

    // ═══════════════════════════════════════════════════════════════
    println!("📖 DEMO 4: Create a Stake-to-Bid Auction");
    println!("─────────────────────────────────────────────────────────────");
    println!("Auction bids are automatically staked and earn rewards!");
    println!("Losing bidders get their bid PLUS earned rewards back.\n");

    env.set_gas(100_000_000_000u64);
    let starting_price = U512::from(200 * CSPR);
    let reserve_price = U512::from(300 * CSPR);
    let duration = 24 * 60 * 60 * 1000; // 24 hours

    let auction_id = auction.create_auction(
        token_id,
        starting_price,
        reserve_price,
        Some(duration)
    );

    let auction_data = auction.get_auction(auction_id);
    println!("✅ Created Auction #{}", auction_id);
    println!("   NFT: #{}", token_id);
    println!("   Starting Price: {} CSPR", auction_data.starting_price / U512::from(CSPR));
    println!("   Reserve Price: {} CSPR", auction_data.reserve_price / U512::from(CSPR));
    println!("   Duration: 24 hours");
    println!("\n");

    // ═══════════════════════════════════════════════════════════════
    println!("📖 DEMO 5: Place a Bid (Auto-Staked)");
    println!("─────────────────────────────────────────────────────────────");
    println!("Bids are automatically delegated to earn staking rewards.\n");

    env.set_gas(150_000_000_000u64);
    let bid_amount = U512::from(250 * CSPR);
    auction.with_tokens(bid_amount).place_bid(auction_id);

    let after_bid = auction.get_auction(auction_id);
    println!("✅ Placed bid of {} CSPR", bid_amount / U512::from(CSPR));
    println!("   Current High Bid: {} CSPR", after_bid.highest_bid / U512::from(CSPR));
    println!("   Your bid is now earning staking rewards! 📈");
    println!("\n");

    // ═══════════════════════════════════════════════════════════════
    println!("📖 DEMO 6: View Protocol Stats");
    println!("─────────────────────────────────────────────────────────────\n");

    let total_supply = nft.total_supply();
    let total_staked = nft.get_total_staked();
    let marketplace_fee = marketplace.get_marketplace_fee();
    let royalty_fee = marketplace.get_royalty_fee();

    println!("📊 Frost Protocol Stats:");
    println!("   Total NFTs Minted: {}", total_supply);
    println!("   Total CSPR in Vaults: {} CSPR", total_staked / U512::from(CSPR));
    println!("   Marketplace Fee: {}%", marketplace_fee as f64 / 100.0);
    println!("   Creator Royalty: {}%", royalty_fee as f64 / 100.0);
    println!("\n");

    // ═══════════════════════════════════════════════════════════════
    println!("╔══════════════════════════════════════════════════════════════╗");
    println!("║                     DEMO COMPLETE! ✨                        ║");
    println!("╠══════════════════════════════════════════════════════════════╣");
    println!("║                                                              ║");
    println!("║  Key Features Demonstrated:                                  ║");
    println!("║  • Yield-bearing NFTs with attached staking vaults           ║");
    println!("║  • Add/withdraw stake from NFT vaults                        ║");
    println!("║  • Marketplace listings (vault transfers with NFT)           ║");
    println!("║  • Stake-to-bid auctions (bids earn rewards)                 ║");
    println!("║                                                              ║");
    println!("╚══════════════════════════════════════════════════════════════╝");
    println!("\n");
}
