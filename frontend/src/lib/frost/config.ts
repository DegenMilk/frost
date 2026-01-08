/**
 * Frost Contract Configuration
 *
 * Contains network configurations and deployed contract addresses.
 * Update these when deploying to different networks.
 */

export type NetworkType = 'localnet' | 'testnet' | 'mainnet';

export interface NetworkConfig {
  name: string;
  chainName: string;
  nodeUrl: string;
  eventStreamUrl: string;
  contracts: {
    frostNft: string;
    frostMarketplace: string;
    frostAuction: string;
  };
}

/** Network configurations */
export const NETWORKS: Record<NetworkType, NetworkConfig> = {
  localnet: {
    name: 'Localnet',
    chainName: 'casper-net-1',
    nodeUrl: 'http://localhost:11101/rpc',
    eventStreamUrl: 'http://localhost:18101/events',
    contracts: {
      frostNft: 'hash-be81e52f9eea1ca8f4c5f62318d59c9c64a447a8d1c77b7dec36b842b34143fe',
      frostMarketplace: 'hash-f1395d928c3d28765141e9db2f6eefb51121e4a54dcaa16bc8858a1c0037b177',
      frostAuction: 'hash-b7f520b6fe3511b9f44f2eac60d58e0583dc017c99f89192c2c717c245d1b2f7',
    },
  },
  testnet: {
    name: 'Testnet',
    chainName: 'casper-test',
    nodeUrl: 'https://node.testnet.casper.network/rpc',
    eventStreamUrl: 'https://events.testnet.casper.network/events',
    contracts: {
      frostNft: 'hash-c4b96e107533358129211170b06035b964d61c74897437debb5cbcde94470b50',
      frostMarketplace: 'hash-7ea517e97a04a9b7ef613105e53b5f4787dbe30498f5737c8428ea107686e4a9',
      frostAuction: 'hash-8272744df71502de5b103e9bb7836877d9cf2550bd9d290a0f400da673f65570',
    },
  },
  mainnet: {
    name: 'Mainnet',
    chainName: 'casper',
    nodeUrl: 'https://node.mainnet.casper.network/rpc',
    eventStreamUrl: 'https://events.mainnet.casper.network/events',
    contracts: {
      // Update after mainnet deployment
      frostNft: '',
      frostMarketplace: '',
      frostAuction: '',
    },
  },
};

/** Get current network from environment or default to localnet */
export function getCurrentNetwork(): NetworkType {
  const env = process.env.NEXT_PUBLIC_CASPER_NETWORK as NetworkType;
  return env && env in NETWORKS ? env : 'localnet';
}

/** Get configuration for current network */
export function getNetworkConfig(): NetworkConfig {
  return NETWORKS[getCurrentNetwork()];
}

/** Contract entry points (function names) */
export const ENTRY_POINTS = {
  // FrostNft
  NFT_MINT: 'mint',
  NFT_STAKE_TO_VAULT: 'stake_to_vault',
  NFT_UNSTAKE_FROM_VAULT: 'unstake_from_vault',
  NFT_COMPOUND_VAULT: 'compound_vault',
  NFT_GET_VAULT: 'get_vault',
  NFT_OWNER_OF: 'owner_of',
  NFT_METADATA_OF: 'metadata_of',
  NFT_TOTAL_SUPPLY: 'total_supply',
  NFT_GET_TOTAL_STAKED: 'get_total_staked',

  // FrostMarketplace
  MARKETPLACE_LIST: 'list',
  MARKETPLACE_CANCEL_LISTING: 'cancel_listing',
  MARKETPLACE_BUY: 'buy',
  MARKETPLACE_GET_LISTING: 'get_listing',
  MARKETPLACE_GET_MARKETPLACE_FEE: 'get_marketplace_fee',
  MARKETPLACE_GET_ROYALTY_FEE: 'get_royalty_fee',

  // FrostAuction
  AUCTION_CREATE: 'create_auction',
  AUCTION_PLACE_BID: 'place_bid',
  AUCTION_SETTLE: 'settle_auction',
  AUCTION_CLAIM_BID: 'claim_bid',
  AUCTION_GET_AUCTION: 'get_auction',
  AUCTION_GET_BID: 'get_bid',
} as const;

/** Default gas amounts for different operations (in motes) */
export const GAS_LIMITS = {
  MINT: '100000000000', // 100 CSPR
  STAKE: '100000000000', // 100 CSPR
  UNSTAKE: '100000000000', // 100 CSPR
  LIST: '100000000000', // 100 CSPR
  BUY: '150000000000', // 150 CSPR
  CREATE_AUCTION: '100000000000', // 100 CSPR
  PLACE_BID: '150000000000', // 150 CSPR
  SETTLE_AUCTION: '200000000000', // 200 CSPR
  VIEW_CALL: '50000000000', // 50 CSPR
} as const;
