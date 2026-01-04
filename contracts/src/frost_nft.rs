//! FrostNft - CEP-78 NFT with attached staking vaults
//!
//! Each NFT has a staking vault that can hold CSPR and earn staking rewards.
//! When the NFT is transferred (sold), the vault transfers with it.

use alloc::string::String;
use odra::casper_types::{PublicKey, U512};
use odra::prelude::*;

use crate::errors::FrostError;
use crate::events::{NftMinted, NftTransferred, StakedToVault, UnstakedFromVault, VaultCompounded};
use crate::types::StakingVault;

#[odra::module]
pub struct FrostNft {
    // NFT state (simplified CEP-78)
    owners: Mapping<u64, Address>,
    metadata: Mapping<u64, String>,
    next_token_id: Var<u64>,

    // Staking vaults per token
    vaults: Mapping<u64, StakingVault>,

    // Staking config
    validator: Var<PublicKey>,
    total_staked: Var<U512>,

    // Permissions
    marketplace: Var<Address>,
    admin: Var<Address>,
}

#[odra::module]
impl FrostNft {
    /// Initialize the NFT contract
    #[odra(init)]
    pub fn init(
        &mut self,
        validator: PublicKey,
        admin: Address,
    ) {
        self.validator.set(validator);
        self.admin.set(admin);
        self.next_token_id.set(0);
        self.total_staked.set(U512::zero());
    }

    // ============ MINTING ============

    /// Mint NFT with optional initial stake
    #[odra(payable)]
    pub fn mint(&mut self, to: Address, metadata_uri: String) -> u64 {
        let token_id = self.next_token_id.get_or_default();
        self.next_token_id.set(token_id + 1);

        let initial_stake = self.env().attached_value();

        // Store NFT
        self.owners.set(&token_id, to.clone());
        self.metadata.set(&token_id, metadata_uri);

        // Create vault
        let vault = StakingVault {
            staked_cspr: initial_stake,
            accumulated_rewards: U512::zero(),
            last_compound: self.env().get_block_time(),
            is_staked: initial_stake > U512::zero(),
        };
        self.vaults.set(&token_id, vault);

        // Stake if CSPR attached
        if initial_stake > U512::zero() {
            self.delegate_to_validator(initial_stake);
            let total = self.total_staked.get_or_default() + initial_stake;
            self.total_staked.set(total);
        }

        self.env().emit_event(NftMinted {
            token_id,
            owner: to,
            initial_stake,
        });

        token_id
    }

    // ============ VAULT OPERATIONS ============

    /// Add CSPR to NFT's staking vault
    #[odra(payable)]
    pub fn stake_to_vault(&mut self, token_id: u64) -> U512 {
        let caller = self.env().caller();
        let amount = self.env().attached_value();

        if amount == U512::zero() {
            self.env().revert(FrostError::InvalidAmount);
        }

        // Verify ownership
        let owner = self.owner_of(token_id);
        if caller != owner {
            self.env().revert(FrostError::NotOwner);
        }

        // Update vault
        let mut vault = self.vaults.get(&token_id).unwrap_or_default();
        vault.staked_cspr = vault.staked_cspr + amount;
        vault.is_staked = true;
        self.vaults.set(&token_id, vault.clone());

        // Delegate
        self.delegate_to_validator(amount);
        let total = self.total_staked.get_or_default() + amount;
        self.total_staked.set(total);

        self.env().emit_event(StakedToVault {
            token_id,
            amount,
            new_total: vault.staked_cspr,
        });

        vault.staked_cspr
    }

    /// Request unstake from NFT vault
    pub fn unstake_from_vault(&mut self, token_id: u64, amount: U512) {
        let caller = self.env().caller();

        // Verify ownership
        let owner = self.owner_of(token_id);
        if caller != owner {
            self.env().revert(FrostError::NotOwner);
        }

        let mut vault = self.vaults.get(&token_id).unwrap_or_default();
        if vault.staked_cspr < amount {
            self.env().revert(FrostError::InsufficientVaultBalance);
        }

        // Update vault
        vault.staked_cspr = vault.staked_cspr - amount;
        if vault.staked_cspr == U512::zero() {
            vault.is_staked = false;
        }
        self.vaults.set(&token_id, vault.clone());

        // Undelegate
        self.undelegate_from_validator(amount);
        let total = self.total_staked.get_or_default() - amount;
        self.total_staked.set(total);

        self.env().emit_event(UnstakedFromVault {
            token_id,
            amount,
            remaining: vault.staked_cspr,
        });

        // Note: Caller must handle withdrawal queue separately
    }

    /// Compound rewards for an NFT vault
    pub fn compound_vault(&mut self, token_id: u64) -> U512 {
        let mut vault = self.vaults.get(&token_id).unwrap_or_default();

        if !vault.is_staked || vault.staked_cspr == U512::zero() {
            return U512::zero();
        }

        // Calculate share of total rewards
        let total_rewards = self.get_pending_rewards();
        let total_staked = self.total_staked.get_or_default();

        if total_staked == U512::zero() || total_rewards == U512::zero() {
            return U512::zero();
        }

        // Vault's share = (vault.staked_cspr / total_staked) * total_rewards
        let vault_rewards = (vault.staked_cspr * total_rewards) / total_staked;

        vault.accumulated_rewards = vault.accumulated_rewards + vault_rewards;
        vault.staked_cspr = vault.staked_cspr + vault_rewards;
        vault.last_compound = self.env().get_block_time();
        self.vaults.set(&token_id, vault.clone());

        self.env().emit_event(VaultCompounded {
            token_id,
            rewards: vault_rewards,
            new_total: vault.staked_cspr,
        });

        vault_rewards
    }

    // ============ VIEW FUNCTIONS ============

    pub fn owner_of(&self, token_id: u64) -> Address {
        self.owners
            .get(&token_id)
            .unwrap_or_revert_with(&self.env(), FrostError::TokenNotFound)
    }

    pub fn metadata_of(&self, token_id: u64) -> String {
        self.metadata.get(&token_id).unwrap_or_default()
    }

    pub fn get_vault(&self, token_id: u64) -> StakingVault {
        self.vaults.get(&token_id).unwrap_or_default()
    }

    pub fn get_vault_value(&self, token_id: u64) -> U512 {
        let vault = self.vaults.get(&token_id).unwrap_or_default();
        vault.staked_cspr + vault.accumulated_rewards
    }

    pub fn get_total_staked(&self) -> U512 {
        self.total_staked.get_or_default()
    }

    pub fn total_supply(&self) -> u64 {
        self.next_token_id.get_or_default()
    }

    // ============ MARKETPLACE INTEGRATION ============

    /// Transfer NFT with vault (called by marketplace)
    pub fn transfer_with_vault(&mut self, token_id: u64, from: Address, to: Address) {
        // Only marketplace can call
        let marketplace = self
            .marketplace
            .get()
            .unwrap_or_revert_with(&self.env(), FrostError::MarketplaceNotSet);
        if self.env().caller() != marketplace {
            self.env().revert(FrostError::NotAdmin);
        }

        // Verify current owner
        let current_owner = self.owner_of(token_id);
        if current_owner != from {
            self.env().revert(FrostError::NotOwner);
        }

        // Transfer NFT
        self.owners.set(&token_id, to.clone());
        // Vault stays attached - staking position transfers with NFT

        self.env().emit_event(NftTransferred { token_id, from, to });
    }

    pub fn set_marketplace(&mut self, marketplace: Address) {
        self.require_admin();
        self.marketplace.set(marketplace);
    }

    // ============ STAKING INTERNALS ============

    fn delegate_to_validator(&self, amount: U512) {
        if amount == U512::zero() {
            return;
        }
        let validator = self
            .validator
            .get()
            .unwrap_or_revert_with(&self.env(), FrostError::ValidatorNotSet);

        #[cfg(target_arch = "wasm32")]
        self.env().delegate(validator, amount);
    }

    fn undelegate_from_validator(&self, amount: U512) {
        if amount == U512::zero() {
            return;
        }
        let validator = self
            .validator
            .get()
            .unwrap_or_revert_with(&self.env(), FrostError::ValidatorNotSet);

        #[cfg(target_arch = "wasm32")]
        self.env().undelegate(validator, amount);
    }

    fn get_pending_rewards(&self) -> U512 {
        #[cfg(target_arch = "wasm32")]
        {
            let validator = self.validator.get().unwrap();
            let current = self.env().delegated_amount(validator);
            let tracked = self.total_staked.get_or_default();
            if current > tracked {
                current - tracked
            } else {
                U512::zero()
            }
        }

        #[cfg(not(target_arch = "wasm32"))]
        U512::zero()
    }

    fn require_admin(&self) {
        let admin = self
            .admin
            .get()
            .unwrap_or_revert_with(&self.env(), FrostError::NotAdmin);
        if self.env().caller() != admin {
            self.env().revert(FrostError::NotAdmin);
        }
    }
}
