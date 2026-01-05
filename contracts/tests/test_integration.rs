//! Integration tests - Full flow tests across all contracts

mod test_utils;

use odra::casper_types::U512;
use odra::host::HostRef;
use odra::prelude::*;

use frost::events::{NftMinted, NftTransferred, Sold, AuctionSettled};

use test_utils::*;

// ============ FULL SALE FLOW TESTS ============

#[test]
fn test_full_sale_flow() {
    // Mint → List → Buy → Verify transfer
    let mut test = setup();

    // Step 1: User1 mints NFT with vault
    test.env.set_caller(test.user1);
    let initial_stake = U512::from(50u64 * CSPR);
    let token_id = test.nft.with_tokens(initial_stake).mint(
        test.user1,
        "ipfs://frost-genesis-1".to_string(),
    );

    assert_eq!(test.nft.owner_of(token_id), test.user1);
    assert_eq!(test.nft.get_vault(token_id).staked_cspr, initial_stake);

    // Step 2: User1 lists NFT
    let price = U512::from(100u64 * CSPR);
    let listing_id = test.marketplace.list(token_id, price);

    let listing = test.marketplace.get_listing(listing_id);
    assert!(listing.is_active);
    assert_eq!(listing.price, price);

    // Step 3: User2 buys NFT
    test.env.set_caller(test.user2);
    test.marketplace.with_tokens(price).buy(listing_id);

    // Step 4: Verify listing is inactive
    let listing = test.marketplace.get_listing(listing_id);
    assert!(!listing.is_active);

    // Verify Sold event
    let marketplace_fee = U512::from(2_500_000_000u64); // 2.5%
    let royalty_fee = U512::from(5_000_000_000u64); // 5%

    let expected_sold = Sold {
        listing_id,
        token_id,
        seller: test.user1,
        buyer: test.user2,
        price,
        marketplace_fee,
        royalty_fee,
    };
    assert!(test.env.emitted_event(&test.marketplace, expected_sold));
}

#[test]
fn test_full_auction_flow() {
    // Mint → Auction → Bid → Settle → Claim
    let mut test = setup();

    // Step 1: User1 mints NFT
    test.env.set_caller(test.user1);
    let token_id = test.nft.mint(test.user1, "ipfs://auction-nft".to_string());

    // Step 2: User1 creates auction
    let starting_price = U512::from(20u64 * CSPR);
    let reserve_price = U512::from(50u64 * CSPR);
    let duration = 10000u64; // 10 seconds for test

    let auction_id = test.auction.create_auction(
        token_id,
        starting_price,
        reserve_price,
        Some(duration),
    );

    // Step 3: User2 bids (below reserve)
    test.env.set_caller(test.user2);
    let bid2 = U512::from(30u64 * CSPR);
    test.auction.with_tokens(bid2).place_bid(auction_id);

    // Step 4: User3 bids (above reserve, wins)
    test.env.set_caller(test.user3);
    let bid3 = U512::from(60u64 * CSPR);
    test.auction.with_tokens(bid3).place_bid(auction_id);

    // Verify bids are staked
    assert!(test.auction.get_total_bid_staked() > U512::zero());

    // Step 5: End auction and settle - wait 15 min after last bid
    test.env.advance_block_time(15 * 60 * 1000 + 10000);
    test.auction.settle_auction(auction_id);

    let auction = test.auction.get_auction(auction_id);
    assert!(auction.is_settled);
    assert_eq!(auction.highest_bidder, Some(test.user3));

    // Verify AuctionSettled event
    let expected_settled = AuctionSettled {
        auction_id,
        token_id,
        winner: Some(test.user3),
        winning_bid: bid3,
        reserve_met: true,
    };
    assert!(test.env.emitted_event(&test.auction, expected_settled));

    // Step 6: User2 claims losing bid
    test.env.set_caller(test.user2);
    let withdrawal_id = test.auction.claim_bid(auction_id);

    // Step 7: After unbonding (14 hours), User2 claims CSPR
    test.env.advance_block_time(14 * 60 * 60 * 1000 + 10000);
    let claimed = test.auction.claim_withdrawal(withdrawal_id);

    assert!(claimed >= bid2, "Should get back at least the bid amount");
}

#[test]
fn test_vault_persists_through_sale() {
    // Verify vault value transfers with NFT on sale
    let mut test = setup();

    // User1 mints with stake
    test.env.set_caller(test.user1);
    let stake = U512::from(75u64 * CSPR);
    let token_id = test.nft.with_tokens(stake).mint(test.user1, "ipfs://1".to_string());

    // Verify initial vault
    let vault_before = test.nft.get_vault(token_id);
    assert_eq!(vault_before.staked_cspr, stake);

    // List and sell
    let price = U512::from(100u64 * CSPR);
    let listing_id = test.marketplace.list(token_id, price);

    test.env.set_caller(test.user2);
    test.marketplace.with_tokens(price).buy(listing_id);

    // Verify vault persists
    let vault_after = test.nft.get_vault(token_id);
    assert_eq!(vault_after.staked_cspr, stake, "Vault should persist through sale");
    assert!(vault_after.is_staked, "Vault should still be staked");
}

#[test]
fn test_multiple_bids_auction() {
    // Multiple bidders, proper settlement
    let mut test = setup();

    // Setup auction
    test.env.set_caller(test.user1);
    let token_id = test.nft.mint(test.user1, "ipfs://multi-bid".to_string());
    let auction_id = test.auction.create_auction(
        token_id,
        U512::from(10u64 * CSPR),
        U512::from(50u64 * CSPR),
        Some(10000),
    );

    // User2 bids
    test.env.set_caller(test.user2);
    test.auction.with_tokens(U512::from(15u64 * CSPR)).place_bid(auction_id);

    // User3 bids higher
    test.env.set_caller(test.user3);
    test.auction.with_tokens(U512::from(25u64 * CSPR)).place_bid(auction_id);

    // User2 bids again (outbids)
    test.env.set_caller(test.user2);
    test.auction.with_tokens(U512::from(40u64 * CSPR)).place_bid(auction_id);

    // User3 bids above reserve
    test.env.set_caller(test.user3);
    test.auction.with_tokens(U512::from(55u64 * CSPR)).place_bid(auction_id);

    // Verify total staked (all bids)
    let expected_total = U512::from(15u64 * CSPR)
        + U512::from(25u64 * CSPR)
        + U512::from(40u64 * CSPR)
        + U512::from(55u64 * CSPR);
    assert_eq!(test.auction.get_total_bid_staked(), expected_total);

    // End and settle - wait 15 min after last bid
    test.env.advance_block_time(15 * 60 * 1000 + 10000);
    test.auction.settle_auction(auction_id);

    // Verify winner
    let auction = test.auction.get_auction(auction_id);
    assert_eq!(auction.highest_bidder, Some(test.user3));
    assert_eq!(auction.highest_bid, U512::from(55u64 * CSPR));

    // User2 claims all their bids
    test.env.set_caller(test.user2);
    let bids = test.auction.get_auction_bids(auction_id);
    let user2_bids: Vec<_> = bids.iter().filter(|b| b.bidder == test.user2).collect();
    assert_eq!(user2_bids.len(), 2, "User2 should have 2 bids");
}

// ============ ADDITIONAL INTEGRATION SCENARIOS ============

#[test]
fn test_relist_after_cancel() {
    // List → Cancel → Relist → Buy
    let mut test = setup();

    // Mint and list
    test.env.set_caller(test.user1);
    let token_id = test.nft.mint(test.user1, "ipfs://relist".to_string());
    let listing_id = test.marketplace.list(token_id, U512::from(100u64 * CSPR));

    // Cancel
    test.marketplace.cancel_listing(listing_id);

    // Relist at different price
    let new_price = U512::from(150u64 * CSPR);
    let new_listing_id = test.marketplace.list(token_id, new_price);

    // Buy at new price
    test.env.set_caller(test.user2);
    test.marketplace.with_tokens(new_price).buy(new_listing_id);

    // Verify sale
    let listing = test.marketplace.get_listing(new_listing_id);
    assert!(!listing.is_active);
}

#[test]
fn test_stake_before_list() {
    // Stake to vault → List → Buy → Buyer inherits stake
    let mut test = setup();

    // Mint without stake
    test.env.set_caller(test.user1);
    let token_id = test.nft.mint(test.user1, "ipfs://stake-list".to_string());

    // Stake to vault
    let stake1 = U512::from(30u64 * CSPR);
    test.nft.with_tokens(stake1).stake_to_vault(token_id);

    // Stake more
    let stake2 = U512::from(20u64 * CSPR);
    test.nft.with_tokens(stake2).stake_to_vault(token_id);

    // Verify total stake
    let vault = test.nft.get_vault(token_id);
    assert_eq!(vault.staked_cspr, stake1 + stake2);

    // List and sell
    let price = U512::from(100u64 * CSPR);
    let listing_id = test.marketplace.list(token_id, price);

    test.env.set_caller(test.user2);
    test.marketplace.with_tokens(price).buy(listing_id);

    // Verify buyer gets vault
    let vault_after = test.nft.get_vault(token_id);
    assert_eq!(vault_after.staked_cspr, stake1 + stake2);
}

#[test]
fn test_auction_no_bids() {
    // Create auction → No bids → Settle → NFT stays with seller
    let mut test = setup();

    test.env.set_caller(test.user1);
    let token_id = test.nft.mint(test.user1, "ipfs://no-bids".to_string());
    let auction_id = test.auction.create_auction(
        token_id,
        U512::from(100u64 * CSPR),
        U512::from(200u64 * CSPR),
        Some(1000),
    );

    // End without bids
    test.env.advance_block_time(10000);
    test.auction.settle_auction(auction_id);

    // Verify no winner
    let auction = test.auction.get_auction(auction_id);
    assert!(auction.highest_bidder.is_none());
    assert_eq!(auction.highest_bid, U512::zero());

    // Verify event shows reserve not met
    let expected_event = AuctionSettled {
        auction_id,
        token_id,
        winner: None,
        winning_bid: U512::zero(),
        reserve_met: false,
    };
    assert!(test.env.emitted_event(&test.auction, expected_event));
}

#[test]
fn test_total_staked_tracking() {
    // Verify total_staked across multiple NFT mints and vault operations
    let mut test = setup();

    test.env.set_caller(test.user1);

    // Mint NFT 1 with 50 CSPR
    let stake1 = U512::from(50u64 * CSPR);
    let token1 = test.nft.with_tokens(stake1).mint(test.user1, "ipfs://1".to_string());
    assert_eq!(test.nft.get_total_staked(), stake1);

    // Mint NFT 2 with 30 CSPR
    let stake2 = U512::from(30u64 * CSPR);
    let token2 = test.nft.with_tokens(stake2).mint(test.user1, "ipfs://2".to_string());
    assert_eq!(test.nft.get_total_staked(), stake1 + stake2);

    // Add 20 CSPR to NFT 1's vault
    let additional = U512::from(20u64 * CSPR);
    test.nft.with_tokens(additional).stake_to_vault(token1);
    assert_eq!(test.nft.get_total_staked(), stake1 + stake2 + additional);

    // Unstake 15 CSPR from NFT 2
    let unstake = U512::from(15u64 * CSPR);
    test.nft.unstake_from_vault(token2, unstake);
    assert_eq!(test.nft.get_total_staked(), stake1 + stake2 + additional - unstake);
}

#[test]
fn test_combined_marketplace_and_auction_activity() {
    // Both marketplace and auction running simultaneously
    let mut test = setup();

    // User1 creates two NFTs
    test.env.set_caller(test.user1);
    let nft_for_sale = test.nft.mint(test.user1, "ipfs://for-sale".to_string());
    let nft_for_auction = test.nft.mint(test.user1, "ipfs://for-auction".to_string());

    // List one NFT
    let listing_id = test.marketplace.list(nft_for_sale, U512::from(50u64 * CSPR));

    // Auction another NFT
    let auction_id = test.auction.create_auction(
        nft_for_auction,
        U512::from(10u64 * CSPR),
        U512::from(30u64 * CSPR),
        Some(10000),
    );

    // User2 buys the listed NFT
    test.env.set_caller(test.user2);
    test.marketplace.with_tokens(U512::from(50u64 * CSPR)).buy(listing_id);

    // User3 bids on auction
    test.env.set_caller(test.user3);
    test.auction.with_tokens(U512::from(35u64 * CSPR)).place_bid(auction_id);

    // Verify both work independently
    assert!(!test.marketplace.get_listing(listing_id).is_active);
    assert_eq!(test.auction.get_auction(auction_id).highest_bid, U512::from(35u64 * CSPR));

    // End auction - wait 15 min after last bid
    test.env.advance_block_time(15 * 60 * 1000 + 10000);
    test.auction.settle_auction(auction_id);

    // Both settled properly
    assert!(test.auction.get_auction(auction_id).is_settled);
}
