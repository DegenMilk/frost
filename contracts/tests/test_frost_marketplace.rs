//! FrostMarketplace tests - Listing and buying NFTs

mod test_utils;

use odra::casper_types::U512;
use odra::host::HostRef;
use odra::prelude::*;

use frost::errors::FrostError;
use frost::events::{Listed, ListingCancelled, Sold};

use test_utils::*;

// ============ LISTING TESTS ============

#[test]
fn test_list_nft() {
    let mut test = setup();

    // User1 mints NFT
    test.env.set_caller(test.user1);
    let token_id = test.nft.mint(test.user1, "ipfs://1".to_string());

    // List the NFT
    let price = U512::from(100u64 * CSPR);
    let listing_id = test.marketplace.list(token_id, price);

    assert_eq!(listing_id, 0, "First listing should have ID 0");

    // Verify listing
    let listing = test.marketplace.get_listing(listing_id);
    assert_eq!(listing.token_id, token_id);
    assert_eq!(listing.seller, test.user1);
    assert_eq!(listing.price, price);
    assert!(listing.is_active);

    // Verify event
    let expected_event = Listed {
        listing_id,
        token_id,
        seller: test.user1,
        price,
    };
    assert!(test.env.emitted_event(&test.marketplace, expected_event));
}

#[test]
fn test_list_zero_price() {
    let mut test = setup();

    test.env.set_caller(test.user1);
    let token_id = test.nft.mint(test.user1, "ipfs://1".to_string());

    // Try to list with zero price
    let result = test.marketplace.try_list(token_id, U512::zero());

    assert!(result.is_err(), "Should fail with zero price");
    assert_eq!(result.unwrap_err(), FrostError::InvalidAmount.into());
}

#[test]
fn test_list_already_listed() {
    let mut test = setup();

    test.env.set_caller(test.user1);
    let token_id = test.nft.mint(test.user1, "ipfs://1".to_string());

    let price = U512::from(100u64 * CSPR);
    test.marketplace.list(token_id, price);

    // Try to list again
    let result = test.marketplace.try_list(token_id, price);

    assert!(result.is_err(), "Should fail when already listed");
    assert_eq!(result.unwrap_err(), FrostError::AlreadyListed.into());
}

// ============ CANCEL LISTING TESTS ============

#[test]
fn test_cancel_listing() {
    let mut test = setup();

    // Create listing
    test.env.set_caller(test.user1);
    let token_id = test.nft.mint(test.user1, "ipfs://1".to_string());
    let listing_id = test.marketplace.list(token_id, U512::from(100u64 * CSPR));

    // Cancel listing
    test.marketplace.cancel_listing(listing_id);

    // Verify listing is inactive
    let listing = test.marketplace.get_listing(listing_id);
    assert!(!listing.is_active, "Listing should be inactive after cancel");

    // Verify event
    let expected_event = ListingCancelled {
        listing_id,
        token_id,
    };
    assert!(test.env.emitted_event(&test.marketplace, expected_event));
}

#[test]
fn test_cancel_listing_not_seller() {
    let mut test = setup();

    // User1 creates listing
    test.env.set_caller(test.user1);
    let token_id = test.nft.mint(test.user1, "ipfs://1".to_string());
    let listing_id = test.marketplace.list(token_id, U512::from(100u64 * CSPR));

    // User2 tries to cancel
    test.env.set_caller(test.user2);
    let result = test.marketplace.try_cancel_listing(listing_id);

    assert!(result.is_err(), "Should fail when not seller");
    assert_eq!(result.unwrap_err(), FrostError::NotSeller.into());
}

#[test]
fn test_cancel_inactive_listing() {
    let mut test = setup();

    // Create and cancel listing
    test.env.set_caller(test.user1);
    let token_id = test.nft.mint(test.user1, "ipfs://1".to_string());
    let listing_id = test.marketplace.list(token_id, U512::from(100u64 * CSPR));
    test.marketplace.cancel_listing(listing_id);

    // Try to cancel again
    let result = test.marketplace.try_cancel_listing(listing_id);

    assert!(result.is_err(), "Should fail when already cancelled");
    assert_eq!(result.unwrap_err(), FrostError::ListingNotActive.into());
}

// ============ BUY TESTS ============

#[test]
fn test_buy_nft() {
    let mut test = setup();

    // User1 lists NFT
    test.env.set_caller(test.user1);
    let token_id = test.nft.mint(test.user1, "ipfs://1".to_string());
    let price = U512::from(100u64 * CSPR);
    let listing_id = test.marketplace.list(token_id, price);

    // User2 buys NFT
    test.env.set_caller(test.user2);
    test.marketplace.with_tokens(price).buy(listing_id);

    // Verify listing is no longer active
    let listing = test.marketplace.get_listing(listing_id);
    assert!(!listing.is_active, "Listing should be inactive after purchase");
}

#[test]
fn test_buy_insufficient_payment() {
    let mut test = setup();

    // User1 lists NFT
    test.env.set_caller(test.user1);
    let token_id = test.nft.mint(test.user1, "ipfs://1".to_string());
    let price = U512::from(100u64 * CSPR);
    let listing_id = test.marketplace.list(token_id, price);

    // User2 tries to buy with less than price
    test.env.set_caller(test.user2);
    let insufficient = U512::from(50u64 * CSPR);
    let result = test.marketplace.with_tokens(insufficient).try_buy(listing_id);

    assert!(result.is_err(), "Should fail with insufficient payment");
    assert_eq!(result.unwrap_err(), FrostError::InsufficientPayment.into());
}

#[test]
fn test_buy_inactive_listing() {
    let mut test = setup();

    // Create and cancel listing
    test.env.set_caller(test.user1);
    let token_id = test.nft.mint(test.user1, "ipfs://1".to_string());
    let price = U512::from(100u64 * CSPR);
    let listing_id = test.marketplace.list(token_id, price);
    test.marketplace.cancel_listing(listing_id);

    // Try to buy cancelled listing
    test.env.set_caller(test.user2);
    let result = test.marketplace.with_tokens(price).try_buy(listing_id);

    assert!(result.is_err(), "Should fail on inactive listing");
    assert_eq!(result.unwrap_err(), FrostError::ListingNotActive.into());
}

#[test]
fn test_fee_distribution() {
    let mut test = setup();

    // User1 lists NFT at 100 CSPR
    test.env.set_caller(test.user1);
    let token_id = test.nft.mint(test.user1, "ipfs://1".to_string());
    let price = U512::from(100u64 * CSPR);
    let listing_id = test.marketplace.list(token_id, price);

    // User2 buys
    test.env.set_caller(test.user2);
    test.marketplace.with_tokens(price).buy(listing_id);

    // Verify Sold event with correct fees
    // Marketplace fee: 2.5% = 2.5 CSPR
    // Royalty fee: 5% = 5 CSPR
    let marketplace_fee = U512::from(2_500_000_000u64); // 2.5 CSPR
    let royalty_fee = U512::from(5_000_000_000u64); // 5 CSPR

    let expected_event = Sold {
        listing_id,
        token_id,
        seller: test.user1,
        buyer: test.user2,
        price,
        marketplace_fee,
        royalty_fee,
    };
    assert!(test.env.emitted_event(&test.marketplace, expected_event));
}

#[test]
fn test_buy_with_overpayment() {
    let mut test = setup();

    // User1 lists NFT at 100 CSPR
    test.env.set_caller(test.user1);
    let token_id = test.nft.mint(test.user1, "ipfs://1".to_string());
    let price = U512::from(100u64 * CSPR);
    let listing_id = test.marketplace.list(token_id, price);

    // User2 pays more than price
    test.env.set_caller(test.user2);
    let overpayment = U512::from(150u64 * CSPR);
    test.marketplace.with_tokens(overpayment).buy(listing_id);

    // Transaction should complete (refund handled internally)
    let listing = test.marketplace.get_listing(listing_id);
    assert!(!listing.is_active, "Listing should be inactive");
}

// ============ VIEW FUNCTION TESTS ============

#[test]
fn test_get_listing_by_token() {
    let mut test = setup();

    test.env.set_caller(test.user1);
    let token_id = test.nft.mint(test.user1, "ipfs://1".to_string());
    let price = U512::from(100u64 * CSPR);
    let listing_id = test.marketplace.list(token_id, price);

    let listing = test.marketplace.get_listing_by_token(token_id);
    assert!(listing.is_some());
    assert_eq!(listing.unwrap().id, listing_id);
}

#[test]
fn test_get_listing_by_token_cancelled() {
    let mut test = setup();

    test.env.set_caller(test.user1);
    let token_id = test.nft.mint(test.user1, "ipfs://1".to_string());
    let listing_id = test.marketplace.list(token_id, U512::from(100u64 * CSPR));
    test.marketplace.cancel_listing(listing_id);

    // Should return None for cancelled listing
    let listing = test.marketplace.get_listing_by_token(token_id);
    assert!(listing.is_none());
}

#[test]
fn test_get_fees() {
    let test = setup();

    assert_eq!(test.marketplace.get_marketplace_fee(), 250); // 2.5%
    assert_eq!(test.marketplace.get_royalty_fee(), 500); // 5%
}

// ============ ADMIN TESTS ============

#[test]
fn test_set_marketplace_fee() {
    let mut test = setup();

    test.env.set_caller(test.admin);
    test.marketplace.set_marketplace_fee(300); // 3%

    assert_eq!(test.marketplace.get_marketplace_fee(), 300);
}

#[test]
fn test_set_marketplace_fee_too_high() {
    let mut test = setup();

    test.env.set_caller(test.admin);
    let result = test.marketplace.try_set_marketplace_fee(1500); // 15%

    assert!(result.is_err(), "Should fail when fee exceeds max");
}

#[test]
fn test_pause_marketplace() {
    let mut test = setup();

    // Admin pauses
    test.env.set_caller(test.admin);
    test.marketplace.pause();

    // User tries to list
    test.env.set_caller(test.user1);
    let token_id = test.nft.mint(test.user1, "ipfs://1".to_string());
    let result = test.marketplace.try_list(token_id, U512::from(100u64 * CSPR));

    assert!(result.is_err(), "Should fail when paused");
    assert_eq!(result.unwrap_err(), FrostError::ContractPaused.into());
}

#[test]
fn test_unpause_marketplace() {
    let mut test = setup();

    // Pause then unpause
    test.env.set_caller(test.admin);
    test.marketplace.pause();
    test.marketplace.unpause();

    // User should be able to list
    test.env.set_caller(test.user1);
    let token_id = test.nft.mint(test.user1, "ipfs://1".to_string());
    let listing_id = test.marketplace.list(token_id, U512::from(100u64 * CSPR));

    assert_eq!(listing_id, 0);
}
