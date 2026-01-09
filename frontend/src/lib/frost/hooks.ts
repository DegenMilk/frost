/**
 * Frost React Hooks
 *
 * Provides React hooks for Frost contract interactions.
 * These hooks manage state, loading, and error handling.
 */

'use client';

import { useState, useCallback } from 'react';
import { CLPublicKey, DeployUtil } from 'casper-js-sdk';
import { FrostClient, getFrostClient } from './client';
import type { StakingVault, Listing, Auction } from './types';

/** Hook state type */
interface HookState<T> {
  data: T | null;
  loading: boolean;
  error: Error | null;
}

/** Transaction result */
interface TxResult {
  deployHash: string;
  success: boolean;
}

// ============ NFT HOOKS ============

/**
 * Hook for minting an NFT
 */
export function useMintNft() {
  const [state, setState] = useState<HookState<TxResult>>({
    data: null,
    loading: false,
    error: null,
  });

  const mint = useCallback(
    async (
      to: CLPublicKey,
      metadataUri: string,
      senderPublicKey: CLPublicKey,
      initialStakeCspr: number | undefined,
      signDeploy: (deploy: DeployUtil.Deploy) => Promise<DeployUtil.Deploy>
    ) => {
      setState({ data: null, loading: true, error: null });

      try {
        const client = getFrostClient();
        const deploy = await client.createMintDeploy(
          to,
          metadataUri,
          senderPublicKey,
          initialStakeCspr
        );

        const deployHash = await client.signAndSendDeploy(deploy, signDeploy);
        const success = await client.waitForDeploy(deployHash);

        const result = { deployHash, success };
        setState({ data: result, loading: false, error: null });
        return result;
      } catch (err) {
        const error = err instanceof Error ? err : new Error('Unknown error');
        setState({ data: null, loading: false, error });
        throw error;
      }
    },
    []
  );

  return { ...state, mint };
}

/**
 * Hook for staking to an NFT vault
 */
export function useStakeToVault() {
  const [state, setState] = useState<HookState<TxResult>>({
    data: null,
    loading: false,
    error: null,
  });

  const stake = useCallback(
    async (
      tokenId: number,
      amountCspr: number,
      senderPublicKey: CLPublicKey,
      signDeploy: (deploy: DeployUtil.Deploy) => Promise<DeployUtil.Deploy>
    ) => {
      setState({ data: null, loading: true, error: null });

      try {
        const client = getFrostClient();
        const deploy = await client.createStakeToVaultDeploy(
          tokenId,
          amountCspr,
          senderPublicKey
        );

        const deployHash = await client.signAndSendDeploy(deploy, signDeploy);
        const success = await client.waitForDeploy(deployHash);

        const result = { deployHash, success };
        setState({ data: result, loading: false, error: null });
        return result;
      } catch (err) {
        const error = err instanceof Error ? err : new Error('Unknown error');
        setState({ data: null, loading: false, error });
        throw error;
      }
    },
    []
  );

  return { ...state, stake };
}

/**
 * Hook for unstaking from an NFT vault
 */
export function useUnstakeFromVault() {
  const [state, setState] = useState<HookState<TxResult>>({
    data: null,
    loading: false,
    error: null,
  });

  const unstake = useCallback(
    async (
      tokenId: number,
      amountCspr: number,
      senderPublicKey: CLPublicKey,
      signDeploy: (deploy: DeployUtil.Deploy) => Promise<DeployUtil.Deploy>
    ) => {
      setState({ data: null, loading: true, error: null });

      try {
        const client = getFrostClient();
        const deploy = await client.createUnstakeFromVaultDeploy(
          tokenId,
          amountCspr,
          senderPublicKey
        );

        const deployHash = await client.signAndSendDeploy(deploy, signDeploy);
        const success = await client.waitForDeploy(deployHash);

        const result = { deployHash, success };
        setState({ data: result, loading: false, error: null });
        return result;
      } catch (err) {
        const error = err instanceof Error ? err : new Error('Unknown error');
        setState({ data: null, loading: false, error });
        throw error;
      }
    },
    []
  );

  return { ...state, unstake };
}

// ============ MARKETPLACE HOOKS ============

/**
 * Hook for listing an NFT
 */
export function useListNft() {
  const [state, setState] = useState<HookState<TxResult>>({
    data: null,
    loading: false,
    error: null,
  });

  const list = useCallback(
    async (
      tokenId: number,
      priceCspr: number,
      senderPublicKey: CLPublicKey,
      signDeploy: (deploy: DeployUtil.Deploy) => Promise<DeployUtil.Deploy>
    ) => {
      setState({ data: null, loading: true, error: null });

      try {
        const client = getFrostClient();
        const deploy = await client.createListDeploy(
          tokenId,
          priceCspr,
          senderPublicKey
        );

        const deployHash = await client.signAndSendDeploy(deploy, signDeploy);
        const success = await client.waitForDeploy(deployHash);

        const result = { deployHash, success };
        setState({ data: result, loading: false, error: null });
        return result;
      } catch (err) {
        const error = err instanceof Error ? err : new Error('Unknown error');
        setState({ data: null, loading: false, error });
        throw error;
      }
    },
    []
  );

  return { ...state, list };
}

/**
 * Hook for buying an NFT
 */
export function useBuyNft() {
  const [state, setState] = useState<HookState<TxResult>>({
    data: null,
    loading: false,
    error: null,
  });

  const buy = useCallback(
    async (
      listingId: number,
      priceCspr: number,
      senderPublicKey: CLPublicKey,
      signDeploy: (deploy: DeployUtil.Deploy) => Promise<DeployUtil.Deploy>
    ) => {
      setState({ data: null, loading: true, error: null });

      try {
        const client = getFrostClient();
        const deploy = await client.createBuyDeploy(
          listingId,
          priceCspr,
          senderPublicKey
        );

        const deployHash = await client.signAndSendDeploy(deploy, signDeploy);
        const success = await client.waitForDeploy(deployHash);

        const result = { deployHash, success };
        setState({ data: result, loading: false, error: null });
        return result;
      } catch (err) {
        const error = err instanceof Error ? err : new Error('Unknown error');
        setState({ data: null, loading: false, error });
        throw error;
      }
    },
    []
  );

  return { ...state, buy };
}

// ============ AUCTION HOOKS ============

/**
 * Hook for creating an auction
 */
export function useCreateAuction() {
  const [state, setState] = useState<HookState<TxResult>>({
    data: null,
    loading: false,
    error: null,
  });

  const createAuction = useCallback(
    async (
      tokenId: number,
      startingPriceCspr: number,
      reservePriceCspr: number,
      durationMs: number,
      senderPublicKey: CLPublicKey,
      signDeploy: (deploy: DeployUtil.Deploy) => Promise<DeployUtil.Deploy>
    ) => {
      setState({ data: null, loading: true, error: null });

      try {
        const client = getFrostClient();
        const deploy = await client.createAuctionDeploy(
          tokenId,
          startingPriceCspr,
          reservePriceCspr,
          durationMs,
          senderPublicKey
        );

        const deployHash = await client.signAndSendDeploy(deploy, signDeploy);
        const success = await client.waitForDeploy(deployHash);

        const result = { deployHash, success };
        setState({ data: result, loading: false, error: null });
        return result;
      } catch (err) {
        const error = err instanceof Error ? err : new Error('Unknown error');
        setState({ data: null, loading: false, error });
        throw error;
      }
    },
    []
  );

  return { ...state, createAuction };
}

/**
 * Hook for placing a bid
 */
export function usePlaceBid() {
  const [state, setState] = useState<HookState<TxResult>>({
    data: null,
    loading: false,
    error: null,
  });

  const placeBid = useCallback(
    async (
      auctionId: number,
      bidAmountCspr: number,
      senderPublicKey: CLPublicKey,
      signDeploy: (deploy: DeployUtil.Deploy) => Promise<DeployUtil.Deploy>
    ) => {
      setState({ data: null, loading: true, error: null });

      try {
        const client = getFrostClient();
        const deploy = await client.createPlaceBidDeploy(
          auctionId,
          bidAmountCspr,
          senderPublicKey
        );

        const deployHash = await client.signAndSendDeploy(deploy, signDeploy);
        const success = await client.waitForDeploy(deployHash);

        const result = { deployHash, success };
        setState({ data: result, loading: false, error: null });
        return result;
      } catch (err) {
        const error = err instanceof Error ? err : new Error('Unknown error');
        setState({ data: null, loading: false, error });
        throw error;
      }
    },
    []
  );

  return { ...state, placeBid };
}

/**
 * Hook for settling an auction
 */
export function useSettleAuction() {
  const [state, setState] = useState<HookState<TxResult>>({
    data: null,
    loading: false,
    error: null,
  });

  const settle = useCallback(
    async (
      auctionId: number,
      senderPublicKey: CLPublicKey,
      signDeploy: (deploy: DeployUtil.Deploy) => Promise<DeployUtil.Deploy>
    ) => {
      setState({ data: null, loading: true, error: null });

      try {
        const client = getFrostClient();
        const deploy = await client.createSettleAuctionDeploy(
          auctionId,
          senderPublicKey
        );

        const deployHash = await client.signAndSendDeploy(deploy, signDeploy);
        const success = await client.waitForDeploy(deployHash);

        const result = { deployHash, success };
        setState({ data: result, loading: false, error: null });
        return result;
      } catch (err) {
        const error = err instanceof Error ? err : new Error('Unknown error');
        setState({ data: null, loading: false, error });
        throw error;
      }
    },
    []
  );

  return { ...state, settle };
}
