//! Deploy remaining contracts (FrostMarketplace and FrostAuction)
//! FrostNft is already deployed at: c4b96e107533358129211170b06035b964d61c74897437debb5cbcde94470b50
//!
//! Usage:
//!   ODRA_CASPER_LIVENET_NODE_ADDRESS="https://node.testnet.casper.network/rpc" \
//!   ODRA_CASPER_LIVENET_CHAIN_NAME="casper-test" \
//!   ODRA_CASPER_LIVENET_SECRET_KEY_PATH="../keys/test_secret_key.pem" \
//!   cargo run --bin deploy_remaining --features livenet --release

use odra::casper_types::{AsymmetricType, PackageHash, PublicKey};
use odra::host::Deployer;
use odra::prelude::{Address, Addressable};

use frost::frost_auction::{FrostAuction, FrostAuctionInitArgs};
use frost::frost_marketplace::{FrostMarketplace, FrostMarketplaceInitArgs};

// Already deployed FrostNft contract package hash
const FROST_NFT_HASH: &str = "c4b96e107533358129211170b06035b964d61c74897437debb5cbcde94470b50";

// Testnet validator public key
const VALIDATOR_PUBLIC_KEY: &str =
    "010615d378f2a3c98b34707722413a43ce72dbbfcc6e6e05a19661bcb8ee67bc40";

fn main() {
    println!("=== Deploy Remaining Frost Contracts ===\n");

    let env = odra_casper_livenet_env::env();
    let deployer = env.caller();
    println!("Deployer account: {:?}", deployer);

    // Parse existing FrostNft address from package hash
    let nft_package_hash = PackageHash::from_formatted_str(&format!("package-{}", FROST_NFT_HASH))
        .expect("Invalid NFT package hash");
    let nft_address = Address::from(nft_package_hash);
    println!("Using existing FrostNft at: {:?}", nft_address);

    let validator =
        PublicKey::from_hex(VALIDATOR_PUBLIC_KEY).expect("Invalid validator public key");

    // Deploy FrostMarketplace
    println!("\n[1/2] Deploying FrostMarketplace...");
    let marketplace_init_args = FrostMarketplaceInitArgs {
        nft_contract: nft_address.clone(),
        treasury: deployer.clone(),
        admin: deployer.clone(),
    };

    env.set_gas(400_000_000_000u64); // 400 CSPR
    let marketplace = FrostMarketplace::deploy(&env, marketplace_init_args);
    let marketplace_address = marketplace.address();
    println!("FrostMarketplace deployed at: {:?}", marketplace_address);

    // Deploy FrostAuction
    println!("\n[2/2] Deploying FrostAuction...");
    let auction_init_args = FrostAuctionInitArgs {
        nft_contract: nft_address.clone(),
        validator,
        admin: deployer.clone(),
    };

    env.set_gas(400_000_000_000u64); // 400 CSPR
    let auction = FrostAuction::deploy(&env, auction_init_args);
    let auction_address = auction.address();
    println!("FrostAuction deployed at: {:?}", auction_address);

    // Summary
    println!("\n=== Deployment Complete ===");
    println!("FrostNft:         {:?}", nft_address);
    println!("FrostMarketplace: {:?}", marketplace_address);
    println!("FrostAuction:     {:?}", auction_address);
}
