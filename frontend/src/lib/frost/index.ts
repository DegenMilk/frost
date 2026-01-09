/**
 * Frost SDK
 *
 * A complete TypeScript SDK for the Frost yield-bearing NFT marketplace.
 *
 * @example
 * ```ts
 * import { FrostClient, useMintNft, formatCspr } from '@/lib/frost';
 *
 * // Create client
 * const client = new FrostClient();
 *
 * // Use hooks in React components
 * const { mint, loading, error } = useMintNft();
 *
 * // Format values
 * console.log(formatCspr('50000000000')); // "50.00"
 * ```
 */

// Types
export * from './types';

// Configuration
export * from './config';

// Client
export { FrostClient, getFrostClient } from './client';

// Hooks
export {
  useMintNft,
  useStakeToVault,
  useUnstakeFromVault,
  useListNft,
  useBuyNft,
  useCreateAuction,
  usePlaceBid,
  useSettleAuction,
} from './hooks';
