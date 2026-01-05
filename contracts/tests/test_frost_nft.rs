//! FrostNft tests - NFT minting and vault operations

mod test_utils;

use odra::casper_types::U512;
use odra::host::HostRef;
use odra::prelude::*;

use frost::errors::FrostError;
use frost::events::{NftMinted, StakedToVault, UnstakedFromVault};

use test_utils::*;

// ============ MINTING TESTS ============

#[test]
fn test_mint_without_stake() {
    let (env, mut nft, _admin, user) = setup_nft_only();

    env.set_caller(user);

    // Mint without attaching CSPR
    let token_id = nft.mint(user, "ipfs://metadata/1".to_string());

    assert_eq!(token_id, 0, "First token should have ID 0");
    assert_eq!(nft.owner_of(token_id), user, "User should own the NFT");
    assert_eq!(nft.total_supply(), 1, "Total supply should be 1");

    // Vault should be empty
    let vault = nft.get_vault(token_id);
    assert_eq!(vault.staked_cspr, U512::zero(), "Vault should have no stake");
    assert!(!vault.is_staked, "Vault should not be marked as staked");
}

#[test]
fn test_mint_with_stake() {
    let (env, mut nft, _admin, user) = setup_nft_only();

    env.set_caller(user);

    let initial_stake = U512::from(50u64 * CSPR);

    // Mint with CSPR attached
    let token_id = nft.with_tokens(initial_stake).mint(user, "ipfs://metadata/1".to_string());

    assert_eq!(token_id, 0, "First token should have ID 0");

    // Vault should have the initial stake
    let vault = nft.get_vault(token_id);
    assert_eq!(vault.staked_cspr, initial_stake, "Vault should have initial stake");
    assert!(vault.is_staked, "Vault should be marked as staked");

    // Verify total staked
    assert_eq!(nft.get_total_staked(), initial_stake, "Total staked should match");

    // Verify event emitted
    let expected_event = NftMinted {
        token_id,
        owner: user,
        initial_stake,
    };
    assert!(env.emitted_event(&nft, expected_event), "Should emit NftMinted event");
}

#[test]
fn test_mint_multiple_nfts() {
    let (env, mut nft, _admin, user) = setup_nft_only();

    env.set_caller(user);

    // Mint 3 NFTs
    let id0 = nft.mint(user, "ipfs://1".to_string());
    let id1 = nft.mint(user, "ipfs://2".to_string());
    let id2 = nft.mint(user, "ipfs://3".to_string());

    assert_eq!(id0, 0);
    assert_eq!(id1, 1);
    assert_eq!(id2, 2);
    assert_eq!(nft.total_supply(), 3);
}

// ============ VAULT STAKE TESTS ============

#[test]
fn test_stake_to_vault() {
    let (env, mut nft, _admin, user) = setup_nft_only();

    env.set_caller(user);

    // Mint NFT without initial stake
    let token_id = nft.mint(user, "ipfs://1".to_string());

    // Stake 25 CSPR to vault
    let stake_amount = U512::from(25u64 * CSPR);
    let new_total = nft.with_tokens(stake_amount).stake_to_vault(token_id);

    assert_eq!(new_total, stake_amount, "New total should equal stake amount");

    let vault = nft.get_vault(token_id);
    assert_eq!(vault.staked_cspr, stake_amount);
    assert!(vault.is_staked);

    // Verify event
    let expected_event = StakedToVault {
        token_id,
        amount: stake_amount,
        new_total: stake_amount,
    };
    assert!(env.emitted_event(&nft, expected_event), "Should emit StakedToVault event");
}

#[test]
fn test_stake_to_vault_accumulates() {
    let (env, mut nft, _admin, user) = setup_nft_only();

    env.set_caller(user);

    // Mint with initial stake
    let initial = U512::from(50u64 * CSPR);
    let token_id = nft.with_tokens(initial).mint(user, "ipfs://1".to_string());

    // Add more stake
    let additional = U512::from(25u64 * CSPR);
    let new_total = nft.with_tokens(additional).stake_to_vault(token_id);

    assert_eq!(new_total, initial + additional, "Total should accumulate");

    let vault = nft.get_vault(token_id);
    assert_eq!(vault.staked_cspr, initial + additional);
}

#[test]
fn test_stake_to_vault_not_owner() {
    let mut test = setup();

    // User1 mints NFT
    test.env.set_caller(test.user1);
    let token_id = test.nft.mint(test.user1, "ipfs://1".to_string());

    // User2 tries to stake to User1's vault
    test.env.set_caller(test.user2);
    let stake_amount = U512::from(10u64 * CSPR);
    let result = test.nft.with_tokens(stake_amount).try_stake_to_vault(token_id);

    assert!(result.is_err(), "Should fail when not owner");
    assert_eq!(result.unwrap_err(), FrostError::NotOwner.into());
}

#[test]
fn test_stake_to_vault_zero_amount() {
    let (env, mut nft, _admin, user) = setup_nft_only();

    env.set_caller(user);
    let token_id = nft.mint(user, "ipfs://1".to_string());

    // Try to stake zero
    let result = nft.try_stake_to_vault(token_id);

    assert!(result.is_err(), "Should fail with zero amount");
    assert_eq!(result.unwrap_err(), FrostError::InvalidAmount.into());
}

// ============ VAULT UNSTAKE TESTS ============

#[test]
fn test_unstake_from_vault() {
    let (env, mut nft, _admin, user) = setup_nft_only();

    env.set_caller(user);

    // Mint with stake
    let initial = U512::from(100u64 * CSPR);
    let token_id = nft.with_tokens(initial).mint(user, "ipfs://1".to_string());

    // Unstake partial amount
    let unstake_amount = U512::from(40u64 * CSPR);
    nft.unstake_from_vault(token_id, unstake_amount);

    let vault = nft.get_vault(token_id);
    let expected_remaining = initial - unstake_amount;
    assert_eq!(vault.staked_cspr, expected_remaining);
    assert!(vault.is_staked, "Should still be staked with remaining balance");

    // Verify event
    let expected_event = UnstakedFromVault {
        token_id,
        amount: unstake_amount,
        remaining: expected_remaining,
    };
    assert!(env.emitted_event(&nft, expected_event), "Should emit UnstakedFromVault event");
}

#[test]
fn test_unstake_full_amount() {
    let (env, mut nft, _admin, user) = setup_nft_only();

    env.set_caller(user);

    let initial = U512::from(50u64 * CSPR);
    let token_id = nft.with_tokens(initial).mint(user, "ipfs://1".to_string());

    // Unstake full amount
    nft.unstake_from_vault(token_id, initial);

    let vault = nft.get_vault(token_id);
    assert_eq!(vault.staked_cspr, U512::zero());
    assert!(!vault.is_staked, "Should not be staked when vault is empty");
}

#[test]
fn test_unstake_insufficient_balance() {
    let (env, mut nft, _admin, user) = setup_nft_only();

    env.set_caller(user);

    let initial = U512::from(50u64 * CSPR);
    let token_id = nft.with_tokens(initial).mint(user, "ipfs://1".to_string());

    // Try to unstake more than balance
    let too_much = U512::from(100u64 * CSPR);
    let result = nft.try_unstake_from_vault(token_id, too_much);

    assert!(result.is_err(), "Should fail with insufficient balance");
    assert_eq!(result.unwrap_err(), FrostError::InsufficientVaultBalance.into());
}

#[test]
fn test_unstake_not_owner() {
    let mut test = setup();

    // User1 mints NFT with stake
    test.env.set_caller(test.user1);
    let initial = U512::from(50u64 * CSPR);
    let token_id = test.nft.with_tokens(initial).mint(test.user1, "ipfs://1".to_string());

    // User2 tries to unstake
    test.env.set_caller(test.user2);
    let result = test.nft.try_unstake_from_vault(token_id, initial);

    assert!(result.is_err(), "Should fail when not owner");
    assert_eq!(result.unwrap_err(), FrostError::NotOwner.into());
}

// ============ VIEW FUNCTION TESTS ============

#[test]
fn test_get_vault_value() {
    let (env, mut nft, _admin, user) = setup_nft_only();

    env.set_caller(user);

    let initial = U512::from(75u64 * CSPR);
    let token_id = nft.with_tokens(initial).mint(user, "ipfs://1".to_string());

    let value = nft.get_vault_value(token_id);
    assert_eq!(value, initial, "Vault value should equal staked amount");
}

#[test]
fn test_metadata_of() {
    let (env, mut nft, _admin, user) = setup_nft_only();

    env.set_caller(user);

    let metadata_uri = "ipfs://QmTest123".to_string();
    let token_id = nft.mint(user, metadata_uri.clone());

    assert_eq!(nft.metadata_of(token_id), metadata_uri);
}

#[test]
fn test_token_not_found() {
    let (env, nft, _admin, _user) = setup_nft_only();

    // Try to get owner of non-existent token
    let result = nft.try_owner_of(999);

    assert!(result.is_err());
    assert_eq!(result.unwrap_err(), FrostError::TokenNotFound.into());
}

// ============ TRANSFER TESTS ============

#[test]
fn test_transfer_with_vault() {
    // Note: In Odra MockVM, we cannot set caller to a contract address.
    // This test verifies the basic transfer logic by checking that:
    // 1. The NFT can be minted with a vault
    // 2. The vault persists with correct values
    // Full cross-contract transfer testing requires livenet/integration tests.

    let mut test = setup();

    // User1 mints NFT with vault
    test.env.set_caller(test.user1);
    let initial = U512::from(100u64 * CSPR);
    let token_id = test.nft.with_tokens(initial).mint(test.user1, "ipfs://1".to_string());

    // Verify initial state
    assert_eq!(test.nft.owner_of(token_id), test.user1);
    let vault = test.nft.get_vault(token_id);
    assert_eq!(vault.staked_cspr, initial, "Vault should have initial stake");
    assert!(vault.is_staked, "Vault should be marked as staked");

    // Cross-contract transfer testing is covered in integration tests on localnet
}

#[test]
fn test_transfer_not_marketplace() {
    let mut test = setup();

    // User1 mints NFT
    test.env.set_caller(test.user1);
    let token_id = test.nft.mint(test.user1, "ipfs://1".to_string());

    // Random user tries to call transfer_with_vault
    test.env.set_caller(test.user2);
    let result = test.nft.try_transfer_with_vault(token_id, test.user1, test.user2);

    assert!(result.is_err(), "Only marketplace should be able to transfer");
}
