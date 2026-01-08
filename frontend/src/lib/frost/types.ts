/**
 * Frost TypeScript Types
 *
 * Matches the Rust contract types from frost/contracts/src/types.rs
 */

/** Staking vault attached to an NFT */
export interface StakingVault {
  /** Principal CSPR staked in this vault (in motes) */
  staked_cspr: string;
  /** Accumulated rewards (not yet compounded) */
  accumulated_rewards: string;
  /** Timestamp of last compound operation */
  last_compound: number;
  /** Whether the vault has active delegation */
  is_staked: boolean;
}

/** Marketplace listing for an NFT */
export interface Listing {
  /** Unique listing ID */
  id: number;
  /** NFT token ID being listed */
  token_id: number;
  /** Seller's account hash */
  seller: string;
  /** Listing price in CSPR (motes, excludes vault value) */
  price: string;
  /** When the listing was created (timestamp) */
  created_at: number;
  /** Whether the listing is still active */
  is_active: boolean;
}

/** Auction for an NFT */
export interface Auction {
  /** Unique auction ID */
  id: number;
  /** NFT token ID being auctioned */
  token_id: number;
  /** Seller's account hash */
  seller: string;
  /** Starting price (motes) */
  starting_price: string;
  /** Reserve price (minimum to sell, motes) */
  reserve_price: string;
  /** Auction start timestamp */
  start_time: number;
  /** Auction end timestamp */
  end_time: number;
  /** Current highest bid (motes) */
  highest_bid: string;
  /** Current highest bidder (null if no bids) */
  highest_bidder: string | null;
  /** Whether auction has been settled */
  is_settled: boolean;
}

/** Stake-to-bid entry */
export interface Bid {
  /** Auction this bid is for */
  auction_id: number;
  /** Bidder's account hash */
  bidder: string;
  /** Bid amount in CSPR (motes) */
  amount: string;
  /** When the bid was staked (timestamp) */
  staked_at: number;
  /** Rewards accumulated while staked */
  accumulated_rewards: string;
  /** Whether bid is still active (not claimed) */
  is_active: boolean;
}

/** Withdrawal request for unstaking */
export interface WithdrawalRequest {
  /** Unique withdrawal ID */
  id: number;
  /** User's account hash */
  user: string;
  /** Amount to withdraw (motes) */
  amount: string;
  /** When withdrawal was requested */
  request_time: number;
  /** When withdrawal becomes claimable (after 14h unbonding) */
  claimable_time: number;
  /** Whether withdrawal has been claimed */
  claimed: boolean;
}

/** NFT metadata and vault info combined */
export interface FrostNFT {
  token_id: number;
  owner: string;
  metadata_uri: string;
  vault: StakingVault;
}

/** Constants matching contract */
export const CONSTANTS = {
  /** 1 CSPR in motes */
  CSPR: BigInt('1000000000'),
  /** Unbonding period in milliseconds (14 hours) */
  UNBONDING_PERIOD_MS: 14 * 60 * 60 * 1000,
  /** Default auction duration (7 days) */
  DEFAULT_AUCTION_DURATION_MS: 7 * 24 * 60 * 60 * 1000,
  /** Auction extension when bid in final period (15 minutes) */
  AUCTION_EXTENSION_MS: 15 * 60 * 1000,
} as const;

/** Helper to convert motes to CSPR */
export function motesToCspr(motes: string | bigint): number {
  return Number(BigInt(motes)) / Number(CONSTANTS.CSPR);
}

/** Helper to convert CSPR to motes */
export function csprToMotes(cspr: number): string {
  return (BigInt(Math.floor(cspr * 1e9))).toString();
}

/** Format CSPR amount for display */
export function formatCspr(motes: string | bigint, decimals = 2): string {
  const cspr = motesToCspr(motes.toString());
  return cspr.toLocaleString(undefined, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}
