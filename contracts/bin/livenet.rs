//! Livenet deployment script for Frost contracts
//!
//! Deploys FrostNft, FrostMarketplace, and FrostAuction to Casper.
//!
//! Usage:
//!   cargo run --bin frost_livenet --features livenet

use odra::casper_types::{AsymmetricType, PublicKey};
use odra::host::Deployer;
use odra::prelude::Addressable;

use frost::frost_auction::{FrostAuction, FrostAuctionInitArgs};
use frost::frost_marketplace::{FrostMarketplace, FrostMarketplaceInitArgs};
use frost::frost_nft::{FrostNft, FrostNftInitArgs};

// Testnet validator public key (active validator with ~10M CSPR stake)
const VALIDATOR_PUBLIC_KEY: &str =
    "010615d378f2a3c98b34707722413a43ce72dbbfcc6e6e05a19661bcb8ee67bc40";

fn main() {
    println!("=== Frost Livenet Deployment ===\n");

    // Load the Casper livenet environment
    let env = odra_casper_livenet_env::env();

    // Get deployer account (from secret key in Odra.toml)
    let deployer = env.caller();
    println!("Deployer account: {:?}", deployer);

    let validator =
        PublicKey::from_hex(VALIDATOR_PUBLIC_KEY).expect("Invalid validator public key");

    // Step 1: Deploy FrostNft
    println!("\n[1/3] Deploying FrostNft...");
    let nft_init_args = FrostNftInitArgs {
        validator: validator.clone(),
        admin: deployer.clone(),
    };

    env.set_gas(500_000_000_000u64); // 500 CSPR gas
    let mut nft = FrostNft::deploy(&env, nft_init_args);
    let nft_address = nft.address();
    println!("FrostNft deployed at: {:?}", nft_address);

    // Step 2: Deploy FrostMarketplace
    println!("\n[2/3] Deploying FrostMarketplace...");
    let marketplace_init_args = FrostMarketplaceInitArgs {
        nft_contract: nft_address.clone(),
        treasury: deployer.clone(),
        admin: deployer.clone(),
    };

    env.set_gas(500_000_000_000u64);
    let marketplace = FrostMarketplace::deploy(&env, marketplace_init_args);
    let marketplace_address = marketplace.address();
    println!("FrostMarketplace deployed at: {:?}", marketplace_address);

    // Step 3: Deploy FrostAuction
    println!("\n[3/3] Deploying FrostAuction...");
    let auction_init_args = FrostAuctionInitArgs {
        nft_contract: nft_address.clone(),
        validator,
        admin: deployer.clone(),
    };

    env.set_gas(500_000_000_000u64);
    let auction = FrostAuction::deploy(&env, auction_init_args);
    let auction_address = auction.address();
    println!("FrostAuction deployed at: {:?}", auction_address);

    // Step 4: Link contracts
    println!("\n[4/4] Linking contracts...");
    env.set_gas(50_000_000_000u64);
    nft.set_marketplace(marketplace_address.clone());
    println!("Set marketplace address on NFT contract");

    // Summary
    println!("\n=== Deployment Complete ===");
    println!("FrostNft:         {:?}", nft_address);
    println!("FrostMarketplace: {:?}", marketplace_address);
    println!("FrostAuction:     {:?}", auction_address);
    println!("\nUpdate frontend/src/lib/constants.ts with these addresses!");
}
