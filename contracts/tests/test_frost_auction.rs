//! FrostAuction tests - Stake-to-bid auction system

mod test_utils;

use odra::casper_types::U512;
use odra::host::HostRef;
use odra::prelude::*;

use frost::errors::FrostError;
use frost::events::{AuctionCreated, AuctionSettled, BidClaimed, BidPlaced};
use frost::types::DEFAULT_AUCTION_DURATION_MS;

use test_utils::*;

// ============ AUCTION CREATION TESTS ============

#[test]
fn test_create_auction() {
    let mut test = setup();

    test.env.set_caller(test.user1);
    let token_id = test.nft.mint(test.user1, "ipfs://1".to_string());

    let starting_price = U512::from(20u64 * CSPR);
    let reserve_price = U512::from(50u64 * CSPR);

    let auction_id = test.auction.create_auction(
        token_id,
        starting_price,
        reserve_price,
        None, // default duration
    );

    assert_eq!(auction_id, 0, "First auction should have ID 0");

    let auction = test.auction.get_auction(auction_id);
    assert_eq!(auction.token_id, token_id);
    assert_eq!(auction.seller, test.user1);
    assert_eq!(auction.starting_price, starting_price);
    assert_eq!(auction.reserve_price, reserve_price);
    assert_eq!(auction.highest_bid, U512::zero());
    assert!(auction.highest_bidder.is_none());
    assert!(!auction.is_settled);
}

#[test]
fn test_create_auction_with_custom_duration() {
    let mut test = setup();

    test.env.set_caller(test.user1);
    let token_id = test.nft.mint(test.user1, "ipfs://1".to_string());

    let custom_duration = 3600000u64; // 1 hour
    let auction_id = test.auction.create_auction(
        token_id,
        U512::from(10u64 * CSPR),
        U512::from(20u64 * CSPR),
        Some(custom_duration),
    );

    let auction = test.auction.get_auction(auction_id);
    assert_eq!(
        auction.end_time - auction.start_time,
        custom_duration,
        "Duration should match custom duration"
    );
}

#[test]
fn test_create_auction_invalid_reserve() {
    let mut test = setup();

    test.env.set_caller(test.user1);
    let token_id = test.nft.mint(test.user1, "ipfs://1".to_string());

    // Reserve less than starting price
    let result = test.auction.try_create_auction(
        token_id,
        U512::from(100u64 * CSPR), // starting
        U512::from(50u64 * CSPR),  // reserve (invalid: less than starting)
        None,
    );

    assert!(result.is_err(), "Should fail when reserve < starting");
    assert_eq!(result.unwrap_err(), FrostError::InvalidAmount.into());
}

#[test]
fn test_create_auction_zero_price() {
    let mut test = setup();

    test.env.set_caller(test.user1);
    let token_id = test.nft.mint(test.user1, "ipfs://1".to_string());

    let result = test.auction.try_create_auction(
        token_id,
        U512::zero(),
        U512::from(50u64 * CSPR),
        None,
    );

    assert!(result.is_err(), "Should fail with zero starting price");
    assert_eq!(result.unwrap_err(), FrostError::InvalidAmount.into());
}

// ============ BIDDING TESTS ============

#[test]
fn test_place_bid() {
    let mut test = setup();

    // Create auction
    test.env.set_caller(test.user1);
    let token_id = test.nft.mint(test.user1, "ipfs://1".to_string());
    let starting_price = U512::from(20u64 * CSPR);
    let auction_id = test.auction.create_auction(
        token_id,
        starting_price,
        U512::from(50u64 * CSPR),
        None,
    );

    // Place bid at starting price
    test.env.set_caller(test.user2);
    test.auction.with_tokens(starting_price).place_bid(auction_id);

    // Verify auction state
    let auction = test.auction.get_auction(auction_id);
    assert_eq!(auction.highest_bid, starting_price);
    assert_eq!(auction.highest_bidder, Some(test.user2));

    // Verify total staked
    assert_eq!(test.auction.get_total_bid_staked(), starting_price);

    // Verify event
    let expected_event = BidPlaced {
        auction_id,
        bidder: test.user2,
        amount: starting_price,
        new_end_time: auction.end_time,
    };
    assert!(test.env.emitted_event(&test.auction, expected_event));
}

#[test]
fn test_place_bid_too_low() {
    let mut test = setup();

    // Create auction with 20 CSPR starting price
    test.env.set_caller(test.user1);
    let token_id = test.nft.mint(test.user1, "ipfs://1".to_string());
    let auction_id = test.auction.create_auction(
        token_id,
        U512::from(20u64 * CSPR),
        U512::from(50u64 * CSPR),
        None,
    );

    // Try to bid below starting price
    test.env.set_caller(test.user2);
    let low_bid = U512::from(10u64 * CSPR);
    let result = test.auction.with_tokens(low_bid).try_place_bid(auction_id);

    assert!(result.is_err(), "Should fail with bid too low");
    assert_eq!(result.unwrap_err(), FrostError::BidTooLow.into());
}

#[test]
fn test_outbid_requires_increment() {
    let mut test = setup();

    // Create auction
    test.env.set_caller(test.user1);
    let token_id = test.nft.mint(test.user1, "ipfs://1".to_string());
    let auction_id = test.auction.create_auction(
        token_id,
        U512::from(20u64 * CSPR),
        U512::from(50u64 * CSPR),
        None,
    );

    // First bid
    test.env.set_caller(test.user2);
    let first_bid = U512::from(25u64 * CSPR);
    test.auction.with_tokens(first_bid).place_bid(auction_id);

    // Second bid that's only slightly higher (less than 5% increment)
    test.env.set_caller(test.user3);
    let tiny_increment = U512::from(26u64 * CSPR); // Only 4% higher
    let result = test.auction.with_tokens(tiny_increment).try_place_bid(auction_id);

    assert!(result.is_err(), "Should require minimum 5% increment");
    assert_eq!(result.unwrap_err(), FrostError::BidTooLow.into());
}

#[test]
fn test_place_bid_after_end() {
    let mut test = setup();

    // Create auction with short duration
    test.env.set_caller(test.user1);
    let token_id = test.nft.mint(test.user1, "ipfs://1".to_string());
    let short_duration = 1000u64; // 1 second
    let auction_id = test.auction.create_auction(
        token_id,
        U512::from(20u64 * CSPR),
        U512::from(50u64 * CSPR),
        Some(short_duration),
    );

    // Advance time past end
    test.env.advance_block_time(2000);

    // Try to bid
    test.env.set_caller(test.user2);
    let result = test.auction.with_tokens(U512::from(25u64 * CSPR)).try_place_bid(auction_id);

    assert!(result.is_err(), "Should fail after auction ends");
    assert_eq!(result.unwrap_err(), FrostError::AuctionEnded.into());
}

#[test]
fn test_bid_extends_auction() {
    let mut test = setup();

    // Create auction
    test.env.set_caller(test.user1);
    let token_id = test.nft.mint(test.user1, "ipfs://1".to_string());
    let duration = 1800000u64; // 30 minutes
    let auction_id = test.auction.create_auction(
        token_id,
        U512::from(20u64 * CSPR),
        U512::from(50u64 * CSPR),
        Some(duration),
    );

    let original_end = test.auction.get_auction(auction_id).end_time;

    // Advance to final 10 minutes (should trigger extension)
    test.env.advance_block_time(duration - 600000); // 10 min before end

    // Place bid
    test.env.set_caller(test.user2);
    test.auction.with_tokens(U512::from(25u64 * CSPR)).place_bid(auction_id);

    let new_end = test.auction.get_auction(auction_id).end_time;

    assert!(new_end > original_end, "Auction should be extended");
}

// ============ SETTLEMENT TESTS ============

#[test]
fn test_settle_auction_reserve_met() {
    let mut test = setup();

    // Create auction
    test.env.set_caller(test.user1);
    let token_id = test.nft.mint(test.user1, "ipfs://1".to_string());
    let auction_id = test.auction.create_auction(
        token_id,
        U512::from(20u64 * CSPR),
        U512::from(50u64 * CSPR), // reserve
        Some(1000),
    );

    // Place bid above reserve
    test.env.set_caller(test.user2);
    let winning_bid = U512::from(60u64 * CSPR);
    test.auction.with_tokens(winning_bid).place_bid(auction_id);

    // End auction - must wait 15 minutes after last bid due to auction extension
    test.env.advance_block_time(15 * 60 * 1000 + 10000);

    // Settle
    test.auction.settle_auction(auction_id);

    let auction = test.auction.get_auction(auction_id);
    assert!(auction.is_settled);

    // Verify event
    let expected_event = AuctionSettled {
        auction_id,
        token_id,
        winner: Some(test.user2),
        winning_bid,
        reserve_met: true,
    };
    assert!(test.env.emitted_event(&test.auction, expected_event));
}

#[test]
fn test_settle_auction_reserve_not_met() {
    let mut test = setup();

    // Create auction with high reserve
    test.env.set_caller(test.user1);
    let token_id = test.nft.mint(test.user1, "ipfs://1".to_string());
    let auction_id = test.auction.create_auction(
        token_id,
        U512::from(20u64 * CSPR),
        U512::from(100u64 * CSPR), // high reserve
        Some(1000),
    );

    // Place bid below reserve
    test.env.set_caller(test.user2);
    let bid = U512::from(50u64 * CSPR);
    test.auction.with_tokens(bid).place_bid(auction_id);

    // End and settle - wait 15 min after last bid
    test.env.advance_block_time(15 * 60 * 1000 + 10000);
    test.auction.settle_auction(auction_id);

    // Verify reserve not met
    let expected_event = AuctionSettled {
        auction_id,
        token_id,
        winner: None, // No winner because reserve not met
        winning_bid: bid,
        reserve_met: false,
    };
    assert!(test.env.emitted_event(&test.auction, expected_event));
}

#[test]
fn test_settle_before_end() {
    let mut test = setup();

    test.env.set_caller(test.user1);
    let token_id = test.nft.mint(test.user1, "ipfs://1".to_string());
    let auction_id = test.auction.create_auction(
        token_id,
        U512::from(20u64 * CSPR),
        U512::from(50u64 * CSPR),
        Some(10000), // 10 seconds
    );

    // Try to settle immediately
    let result = test.auction.try_settle_auction(auction_id);

    assert!(result.is_err(), "Should fail before end time");
    assert_eq!(result.unwrap_err(), FrostError::AuctionStillActive.into());
}

#[test]
fn test_settle_already_settled() {
    let mut test = setup();

    test.env.set_caller(test.user1);
    let token_id = test.nft.mint(test.user1, "ipfs://1".to_string());
    let auction_id = test.auction.create_auction(
        token_id,
        U512::from(20u64 * CSPR),
        U512::from(50u64 * CSPR),
        Some(1000),
    );

    // End and settle
    test.env.advance_block_time(2000);
    test.auction.settle_auction(auction_id);

    // Try to settle again
    let result = test.auction.try_settle_auction(auction_id);

    assert!(result.is_err(), "Should fail when already settled");
    assert_eq!(result.unwrap_err(), FrostError::AuctionAlreadySettled.into());
}

// ============ BID CLAIM TESTS ============

#[test]
fn test_claim_losing_bid() {
    let mut test = setup();

    // Create auction
    test.env.set_caller(test.user1);
    let token_id = test.nft.mint(test.user1, "ipfs://1".to_string());
    let auction_id = test.auction.create_auction(
        token_id,
        U512::from(20u64 * CSPR),
        U512::from(50u64 * CSPR),
        Some(1000),
    );

    // User2 bids (will be loser)
    test.env.set_caller(test.user2);
    let bid2 = U512::from(30u64 * CSPR);
    test.auction.with_tokens(bid2).place_bid(auction_id);

    // User3 outbids (will be winner)
    test.env.set_caller(test.user3);
    let bid3 = U512::from(60u64 * CSPR);
    test.auction.with_tokens(bid3).place_bid(auction_id);

    // End and settle - wait 15 min after last bid
    test.env.advance_block_time(15 * 60 * 1000 + 10000);
    test.auction.settle_auction(auction_id);

    // User2 claims losing bid
    test.env.set_caller(test.user2);
    let withdrawal_id = test.auction.claim_bid(auction_id);

    assert!(withdrawal_id == 0, "Should return withdrawal ID");

    // Verify BidClaimed event
    let expected_event = BidClaimed {
        auction_id,
        bidder: test.user2,
        bid_amount: bid2,
        rewards: U512::zero(), // Rewards may be 0 in tests
        withdrawal_id,
    };
    assert!(test.env.emitted_event(&test.auction, expected_event));
}

#[test]
fn test_claim_winning_bid() {
    let mut test = setup();

    // Create auction
    test.env.set_caller(test.user1);
    let token_id = test.nft.mint(test.user1, "ipfs://1".to_string());
    let auction_id = test.auction.create_auction(
        token_id,
        U512::from(20u64 * CSPR),
        U512::from(50u64 * CSPR),
        Some(1000),
    );

    // Only bid
    test.env.set_caller(test.user2);
    let bid = U512::from(60u64 * CSPR);
    test.auction.with_tokens(bid).place_bid(auction_id);

    // End and settle - wait 15 min after last bid
    test.env.advance_block_time(15 * 60 * 1000 + 10000);
    test.auction.settle_auction(auction_id);

    // Winner tries to claim (should fail - their bid goes to seller)
    test.env.set_caller(test.user2);
    let result = test.auction.try_claim_bid(auction_id);

    assert!(result.is_err(), "Winner cannot claim winning bid");
    assert_eq!(result.unwrap_err(), FrostError::NoBidToClaim.into());
}

#[test]
fn test_claim_bid_auction_not_settled() {
    let mut test = setup();

    test.env.set_caller(test.user1);
    let token_id = test.nft.mint(test.user1, "ipfs://1".to_string());
    let auction_id = test.auction.create_auction(
        token_id,
        U512::from(20u64 * CSPR),
        U512::from(50u64 * CSPR),
        None,
    );

    test.env.set_caller(test.user2);
    test.auction.with_tokens(U512::from(30u64 * CSPR)).place_bid(auction_id);

    // Try to claim before settlement
    let result = test.auction.try_claim_bid(auction_id);

    assert!(result.is_err(), "Should fail before settlement");
    assert_eq!(result.unwrap_err(), FrostError::AuctionStillActive.into());
}

// ============ WITHDRAWAL TESTS ============

#[test]
fn test_claim_withdrawal() {
    let mut test = setup();

    // Create auction and run through to claim
    test.env.set_caller(test.user1);
    let token_id = test.nft.mint(test.user1, "ipfs://1".to_string());
    let auction_id = test.auction.create_auction(
        token_id,
        U512::from(20u64 * CSPR),
        U512::from(50u64 * CSPR),
        Some(1000),
    );

    // User2 bids (loser)
    test.env.set_caller(test.user2);
    test.auction.with_tokens(U512::from(30u64 * CSPR)).place_bid(auction_id);

    // User3 outbids
    test.env.set_caller(test.user3);
    test.auction.with_tokens(U512::from(60u64 * CSPR)).place_bid(auction_id);

    // Settle - wait 15 min after last bid
    test.env.advance_block_time(15 * 60 * 1000 + 10000);
    test.auction.settle_auction(auction_id);

    // User2 claims bid
    test.env.set_caller(test.user2);
    let withdrawal_id = test.auction.claim_bid(auction_id);

    // Advance past unbonding period (14 hours in ms + buffer)
    test.env.advance_block_time(14 * 60 * 60 * 1000 + 10000);

    // Claim withdrawal
    let amount = test.auction.claim_withdrawal(withdrawal_id);

    assert!(amount > U512::zero(), "Should receive CSPR back");
}

#[test]
fn test_claim_withdrawal_too_early() {
    let mut test = setup();

    test.env.set_caller(test.user1);
    let token_id = test.nft.mint(test.user1, "ipfs://1".to_string());
    let auction_id = test.auction.create_auction(
        token_id,
        U512::from(20u64 * CSPR),
        U512::from(50u64 * CSPR),
        Some(1000),
    );

    test.env.set_caller(test.user2);
    test.auction.with_tokens(U512::from(30u64 * CSPR)).place_bid(auction_id);

    test.env.set_caller(test.user3);
    test.auction.with_tokens(U512::from(60u64 * CSPR)).place_bid(auction_id);

    test.env.advance_block_time(15 * 60 * 1000 + 10000);
    test.auction.settle_auction(auction_id);

    test.env.set_caller(test.user2);
    let withdrawal_id = test.auction.claim_bid(auction_id);

    // Try to claim immediately (before unbonding) - don't advance more time
    let result = test.auction.try_claim_withdrawal(withdrawal_id);

    assert!(result.is_err(), "Should fail during unbonding");
    assert_eq!(result.unwrap_err(), FrostError::WithdrawalNotReady.into());
}

#[test]
fn test_claim_withdrawal_wrong_user() {
    let mut test = setup();

    test.env.set_caller(test.user1);
    let token_id = test.nft.mint(test.user1, "ipfs://1".to_string());
    let auction_id = test.auction.create_auction(
        token_id,
        U512::from(20u64 * CSPR),
        U512::from(50u64 * CSPR),
        Some(1000),
    );

    test.env.set_caller(test.user2);
    test.auction.with_tokens(U512::from(30u64 * CSPR)).place_bid(auction_id);

    test.env.set_caller(test.user3);
    test.auction.with_tokens(U512::from(60u64 * CSPR)).place_bid(auction_id);

    test.env.advance_block_time(15 * 60 * 1000 + 10000);
    test.auction.settle_auction(auction_id);

    test.env.set_caller(test.user2);
    let withdrawal_id = test.auction.claim_bid(auction_id);

    test.env.advance_block_time(14 * 60 * 60 * 1000 + 10000);

    // User3 tries to claim User2's withdrawal
    test.env.set_caller(test.user3);
    let result = test.auction.try_claim_withdrawal(withdrawal_id);

    assert!(result.is_err(), "Should fail for wrong user");
    assert_eq!(result.unwrap_err(), FrostError::NotYourWithdrawal.into());
}

// ============ VIEW FUNCTION TESTS ============

#[test]
fn test_get_auction_bids() {
    let mut test = setup();

    test.env.set_caller(test.user1);
    let token_id = test.nft.mint(test.user1, "ipfs://1".to_string());
    let auction_id = test.auction.create_auction(
        token_id,
        U512::from(20u64 * CSPR),
        U512::from(50u64 * CSPR),
        None,
    );

    // Multiple bids
    test.env.set_caller(test.user2);
    test.auction.with_tokens(U512::from(25u64 * CSPR)).place_bid(auction_id);

    test.env.set_caller(test.user3);
    test.auction.with_tokens(U512::from(35u64 * CSPR)).place_bid(auction_id);

    let bids = test.auction.get_auction_bids(auction_id);
    assert_eq!(bids.len(), 2, "Should have 2 bids");
}

#[test]
fn test_get_user_auctions() {
    let mut test = setup();

    // Create multiple auctions
    test.env.set_caller(test.user1);
    let token1 = test.nft.mint(test.user1, "ipfs://1".to_string());
    let token2 = test.nft.mint(test.user1, "ipfs://2".to_string());

    let auction1 = test.auction.create_auction(
        token1,
        U512::from(20u64 * CSPR),
        U512::from(50u64 * CSPR),
        None,
    );
    let auction2 = test.auction.create_auction(
        token2,
        U512::from(30u64 * CSPR),
        U512::from(60u64 * CSPR),
        None,
    );

    // User2 bids on both
    test.env.set_caller(test.user2);
    test.auction.with_tokens(U512::from(25u64 * CSPR)).place_bid(auction1);
    test.auction.with_tokens(U512::from(35u64 * CSPR)).place_bid(auction2);

    let user_auctions = test.auction.get_user_auctions(test.user2);
    assert_eq!(user_auctions.len(), 2, "User should be in 2 auctions");
    assert!(user_auctions.contains(&auction1));
    assert!(user_auctions.contains(&auction2));
}
