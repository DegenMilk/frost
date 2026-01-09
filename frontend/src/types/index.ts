// Staking vault attached to each NFT
export interface StakingVault {
  stakedCspr: string; // In motes (1 CSPR = 1e9 motes)
  accumulatedRewards: string;
  lastCompound: number; // Timestamp
}

// NFT with staking vault
export interface FrostNft {
  tokenId: string;
  owner: string;
  name: string;
  description: string;
  image: string;
  attributes?: NftAttribute[];
  stakingVault: StakingVault;
  createdAt: number;
  royaltyPercentage: number; // Basis points (100 = 1%)
  creator: string;
}

export interface NftAttribute {
  traitType: string;
  value: string;
}

// Marketplace listing
export interface Listing {
  listingId: string;
  tokenId: string;
  seller: string;
  price: string; // In motes
  createdAt: number;
  isActive: boolean;
}

// Auction with stake-to-bid (matches contract Auction struct)
export interface Auction {
  auctionId: string;
  tokenId: string;
  seller: string;
  startingPrice: string; // In motes
  reservePrice: string; // Minimum price to sell
  currentBid: string; // highest_bid from contract
  currentBidder: string | null; // highest_bidder from contract
  startTime: number;
  endTime: number;
  isSettled: boolean;
  totalStakedBids: string; // Total CSPR staked in bids (computed from bids)
}

// Individual bid in an auction (matches contract Bid struct)
export interface Bid {
  auctionId: string;
  bidder: string;
  amount: string; // In motes
  stakedAt: number; // Timestamp when bid was placed
  accumulatedRewards: string; // Rewards earned while staked
  isActive: boolean; // Whether bid is still active (not claimed)
}

// Withdrawal request for claiming bid + rewards (matches contract WithdrawalRequest)
export interface WithdrawalRequest {
  id: string;
  user: string;
  amount: string; // Total amount (bid + rewards)
  requestTime: number;
  claimableTime: number; // After 14h unbonding period
  claimed: boolean;
}

// Contract addresses configuration
export interface ContractAddresses {
  frostNft: string;
  frostMarketplace: string;
  frostAuction: string;
}

// Transaction status
export type TransactionStatus = 'idle' | 'pending' | 'success' | 'error';

export interface TransactionState {
  status: TransactionStatus;
  hash?: string;
  error?: string;
}

// Utility functions for formatting
export function formatCspr(motes: string): string {
  const cspr = Number(motes) / 1_000_000_000;
  return cspr.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 4
  });
}

export function parseCsprToMotes(cspr: string): string {
  const motes = Math.floor(Number(cspr) * 1_000_000_000);
  return motes.toString();
}

export function truncateAddress(address: string, start = 8, end = 6): string {
  if (address.length <= start + end) return address;
  return `${address.slice(0, start)}...${address.slice(-end)}`;
}

export function formatTimeRemaining(endTime: number): string {
  const now = Date.now();
  const remaining = endTime - now;

  if (remaining <= 0) return 'Ended';

  const hours = Math.floor(remaining / (1000 * 60 * 60));
  const minutes = Math.floor((remaining % (1000 * 60 * 60)) / (1000 * 60));

  if (hours > 24) {
    const days = Math.floor(hours / 24);
    return `${days}d ${hours % 24}h`;
  }

  return `${hours}h ${minutes}m`;
}

// Constants matching contract
export const UNBONDING_PERIOD_MS = 14 * 60 * 60 * 1000; // 14 hours
export const AUCTION_EXTENSION_MS = 15 * 60 * 1000; // 15 minutes
export const DEFAULT_AUCTION_DURATION_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
export const MIN_BID_INCREMENT_BPS = 500; // 5%

// Calculate minimum next bid
export function calculateMinBid(currentBid: string, startingPrice: string): string {
  const current = BigInt(currentBid);
  const starting = BigInt(startingPrice);

  if (current === BigInt(0)) {
    return startingPrice;
  }

  // 5% increment
  const increment = (current * BigInt(MIN_BID_INCREMENT_BPS)) / BigInt(10000);
  return (current + increment).toString();
}

// Estimate staking rewards for a bid
export function estimateStakingRewards(amount: string, durationMs: number): string {
  // ~9% APY = ~0.00001% per hour (simplified, matching contract)
  const durationHours = Math.floor(durationMs / (60 * 60 * 1000));
  const rewards = (BigInt(amount) * BigInt(durationHours)) / BigInt(100000);
  return rewards.toString();
}

// Format withdrawal status
export function getWithdrawalStatus(withdrawal: WithdrawalRequest): 'pending' | 'ready' | 'claimed' {
  if (withdrawal.claimed) return 'claimed';
  if (Date.now() >= withdrawal.claimableTime) return 'ready';
  return 'pending';
}

// Format time until claimable
export function formatUnbondingTime(claimableTime: number): string {
  const now = Date.now();
  const remaining = claimableTime - now;

  if (remaining <= 0) return 'Ready to claim';

  const hours = Math.floor(remaining / (1000 * 60 * 60));
  const minutes = Math.floor((remaining % (1000 * 60 * 60)) / (1000 * 60));

  return `${hours}h ${minutes}m until claimable`;
}
