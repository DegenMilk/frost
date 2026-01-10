"use client";

import { useState, useCallback, useMemo } from "react";
import { CLPublicKey, DeployUtil } from "casper-js-sdk";
import { useWallet } from "@/providers/wallet-provider";
import { FrostClient } from "@/lib/frost/client";
import { NETWORKS, NetworkType } from "@/lib/frost/config";
import {
  FrostNft,
  Listing,
  Auction,
  Bid,
  WithdrawalRequest,
  ContractAddresses,
  TransactionState,
  StakingVault,
} from "@/types";

// Mock data for testing UI before contracts are deployed
const MOCK_NFTS: FrostNft[] = [
  {
    tokenId: "1",
    owner: "017e...a1b2",
    name: "Frozen Aurora #1",
    description: "A mesmerizing display of frozen northern lights captured in digital form.",
    image: "/nfts/aurora-1.png",
    attributes: [
      { traitType: "Rarity", value: "Legendary" },
      { traitType: "Element", value: "Ice" },
    ],
    stakingVault: {
      stakedCspr: "5000000000000", // 5000 CSPR
      accumulatedRewards: "125000000000", // 125 CSPR
      lastCompound: Date.now() - 86400000,
    },
    createdAt: Date.now() - 86400000 * 7,
    royaltyPercentage: 500, // 5%
    creator: "017e...a1b2",
  },
  {
    tokenId: "2",
    owner: "018f...c3d4",
    name: "Crystal Cavern #42",
    description: "Deep within the glacier, crystalline formations pulse with ancient energy.",
    image: "/nfts/cavern-42.png",
    attributes: [
      { traitType: "Rarity", value: "Epic" },
      { traitType: "Element", value: "Crystal" },
    ],
    stakingVault: {
      stakedCspr: "2500000000000",
      accumulatedRewards: "50000000000",
      lastCompound: Date.now() - 43200000,
    },
    createdAt: Date.now() - 86400000 * 3,
    royaltyPercentage: 300,
    creator: "018f...c3d4",
  },
  {
    tokenId: "3",
    owner: "019a...e5f6",
    name: "Blizzard Spirit",
    description: "The ethereal guardian of the endless winter storms.",
    image: "/nfts/blizzard-spirit.png",
    attributes: [
      { traitType: "Rarity", value: "Rare" },
      { traitType: "Element", value: "Wind" },
    ],
    stakingVault: {
      stakedCspr: "1000000000000",
      accumulatedRewards: "15000000000",
      lastCompound: Date.now() - 21600000,
    },
    createdAt: Date.now() - 86400000 * 5,
    royaltyPercentage: 250,
    creator: "019a...e5f6",
  },
];

const MOCK_LISTINGS: Listing[] = [
  {
    listingId: "1",
    tokenId: "2",
    seller: "018f...c3d4",
    price: "3500000000000", // 3500 CSPR
    createdAt: Date.now() - 86400000,
    isActive: true,
  },
  {
    listingId: "2",
    tokenId: "3",
    seller: "019a...e5f6",
    price: "1200000000000",
    createdAt: Date.now() - 43200000,
    isActive: true,
  },
];

const MOCK_AUCTIONS: Auction[] = [
  {
    auctionId: "1",
    tokenId: "1",
    seller: "017e...a1b2",
    startingPrice: "5000000000000",
    reservePrice: "6000000000000", // 6000 CSPR reserve
    currentBid: "7500000000000",
    currentBidder: "01ab...cd12",
    startTime: Date.now() - 86400000 * 2,
    endTime: Date.now() + 86400000, // Ends in 24h
    isSettled: false,
    totalStakedBids: "15000000000000",
  },
  {
    auctionId: "2",
    tokenId: "2",
    seller: "018f...c3d4",
    startingPrice: "2000000000000",
    reservePrice: "2500000000000",
    currentBid: "2200000000000",
    currentBidder: "01cd...ef34",
    startTime: Date.now() - 86400000,
    endTime: Date.now() + 3600000 * 2, // Ends in 2h (ending soon)
    isSettled: false,
    totalStakedBids: "5000000000000",
  },
  {
    auctionId: "3",
    tokenId: "3",
    seller: "019a...e5f6",
    startingPrice: "1000000000000",
    reservePrice: "1500000000000",
    currentBid: "1800000000000",
    currentBidder: "01ef...gh56",
    startTime: Date.now() - 86400000 * 5,
    endTime: Date.now() - 3600000, // Ended 1h ago
    isSettled: false,
    totalStakedBids: "4500000000000",
  },
];

const MOCK_BIDS: Bid[] = [
  {
    auctionId: "1",
    bidder: "01ab...cd12",
    amount: "7500000000000",
    stakedAt: Date.now() - 3600000,
    accumulatedRewards: "18750000000",
    isActive: true,
  },
  {
    auctionId: "1",
    bidder: "01cd...ef34",
    amount: "6000000000000",
    stakedAt: Date.now() - 7200000,
    accumulatedRewards: "30000000000",
    isActive: true,
  },
  {
    auctionId: "1",
    bidder: "01ef...gh56",
    amount: "5500000000000",
    stakedAt: Date.now() - 10800000,
    accumulatedRewards: "41250000000",
    isActive: true,
  },
];

export function useContracts() {
  const { publicKey, sign, network } = useWallet();
  const [txState, setTxState] = useState<TransactionState>({ status: "idle" });

  // Get network config and create client
  const networkConfig = useMemo(() => NETWORKS[network as NetworkType] || NETWORKS.localnet, [network]);
  const frostClient = useMemo(() => new FrostClient(networkConfig), [networkConfig]);

  // Check if contracts are configured for current network
  const isConfigured = useMemo(() =>
    Boolean(networkConfig.contracts.frostNft &&
            networkConfig.contracts.frostMarketplace &&
            networkConfig.contracts.frostAuction),
    [networkConfig]
  );

  // Helper to sign deploys using wallet
  const signDeploy = useCallback(async (deploy: DeployUtil.Deploy): Promise<DeployUtil.Deploy> => {
    if (!publicKey) throw new Error("Wallet not connected");

    const deployJson = DeployUtil.deployToJson(deploy);
    const signature = await sign(JSON.stringify(deployJson));

    // Convert hex signature string to Uint8Array
    const signatureBytes = Uint8Array.from(
      Buffer.from(signature.replace('0x', ''), 'hex')
    );

    // Apply signature to the deploy
    const signedDeploy = DeployUtil.setSignature(
      deploy,
      signatureBytes,
      CLPublicKey.fromHex(publicKey)
    );

    return signedDeploy;
  }, [publicKey, sign]);

  // ============ NFT Functions ============

  const getAllNfts = useCallback(async (): Promise<FrostNft[]> => {
    if (!isConfigured) {
      console.log("Using mock NFT data - contracts not configured");
      return MOCK_NFTS;
    }

    try {
      // TODO: Query contract for all NFTs
      // For now, return mock data
      return MOCK_NFTS;
    } catch (error) {
      console.error("Failed to fetch NFTs:", error);
      return [];
    }
  }, [isConfigured]);

  const getNftById = useCallback(
    async (tokenId: string): Promise<FrostNft | null> => {
      if (!isConfigured) {
        return MOCK_NFTS.find((nft) => nft.tokenId === tokenId) || null;
      }

      try {
        // TODO: Query contract for specific NFT
        return MOCK_NFTS.find((nft) => nft.tokenId === tokenId) || null;
      } catch (error) {
        console.error("Failed to fetch NFT:", error);
        return null;
      }
    },
    [isConfigured]
  );

  const getNftsByOwner = useCallback(
    async (owner: string): Promise<FrostNft[]> => {
      if (!isConfigured) {
        return MOCK_NFTS.filter((nft) => nft.owner === owner);
      }

      try {
        // TODO: Query contract for owner's NFTs
        return MOCK_NFTS.filter((nft) => nft.owner === owner);
      } catch (error) {
        console.error("Failed to fetch owner NFTs:", error);
        return [];
      }
    },
    [isConfigured]
  );

  const mintNft = useCallback(
    async (
      name: string,
      description: string,
      image: string,
      royaltyPercentage: number,
      initialStake: string
    ): Promise<string | null> => {
      if (!publicKey) {
        setTxState({ status: "error", error: "Wallet not connected" });
        return null;
      }

      if (!isConfigured) {
        // Mock for UI testing when contracts not configured
        setTxState({ status: "pending" });
        await new Promise((resolve) => setTimeout(resolve, 2000));
        const mockHash = `mock-tx-${Date.now()}`;
        setTxState({ status: "success", hash: mockHash });
        return mockHash;
      }

      setTxState({ status: "pending" });

      try {
        // Create metadata URI (in production, upload to IPFS first)
        const metadata = JSON.stringify({ name, description, image, royaltyPercentage });
        const metadataUri = `data:application/json;base64,${btoa(metadata)}`;

        // Create the mint deploy
        const senderPK = CLPublicKey.fromHex(publicKey);
        const initialStakeCspr = initialStake ? Number(initialStake) / 1_000_000_000 : 0;

        const deploy = await frostClient.createMintDeploy(
          senderPK,
          metadataUri,
          senderPK,
          initialStakeCspr > 0 ? initialStakeCspr : undefined
        );

        // Sign and send
        const hash = await frostClient.signAndSendDeploy(deploy, signDeploy);

        setTxState({ status: "success", hash });
        return hash;
      } catch (error) {
        console.error("Mint failed:", error);
        const errorMessage =
          error instanceof Error ? error.message : "Mint failed";
        setTxState({ status: "error", error: errorMessage });
        return null;
      }
    },
    [publicKey, isConfigured, frostClient, signDeploy]
  );

  // ============ Staking Vault Functions ============

  const getVaultInfo = useCallback(
    async (tokenId: string): Promise<StakingVault | null> => {
      const nft = await getNftById(tokenId);
      return nft?.stakingVault || null;
    },
    [getNftById]
  );

  const stakeToVault = useCallback(
    async (tokenId: string, amount: string): Promise<string | null> => {
      if (!publicKey) {
        setTxState({ status: "error", error: "Wallet not connected" });
        return null;
      }

      setTxState({ status: "pending" });

      try {
        // TODO: Build and sign stake deploy
        await new Promise((resolve) => setTimeout(resolve, 2000));
        const mockHash = `mock-stake-${Date.now()}`;
        setTxState({ status: "success", hash: mockHash });
        return mockHash;
      } catch (error) {
        const errorMessage =
          error instanceof Error ? error.message : "Stake failed";
        setTxState({ status: "error", error: errorMessage });
        return null;
      }
    },
    [publicKey]
  );

  const compoundRewards = useCallback(
    async (tokenId: string): Promise<string | null> => {
      if (!publicKey) {
        setTxState({ status: "error", error: "Wallet not connected" });
        return null;
      }

      setTxState({ status: "pending" });

      try {
        // TODO: Build and sign compound deploy
        await new Promise((resolve) => setTimeout(resolve, 2000));
        const mockHash = `mock-compound-${Date.now()}`;
        setTxState({ status: "success", hash: mockHash });
        return mockHash;
      } catch (error) {
        const errorMessage =
          error instanceof Error ? error.message : "Compound failed";
        setTxState({ status: "error", error: errorMessage });
        return null;
      }
    },
    [publicKey]
  );

  // ============ Marketplace Functions ============

  const getAllListings = useCallback(async (): Promise<Listing[]> => {
    if (!isConfigured) {
      return MOCK_LISTINGS;
    }

    try {
      // TODO: Query contract for all listings
      return MOCK_LISTINGS;
    } catch (error) {
      console.error("Failed to fetch listings:", error);
      return [];
    }
  }, [isConfigured]);

  const createListing = useCallback(
    async (tokenId: string, price: string): Promise<string | null> => {
      if (!publicKey) {
        setTxState({ status: "error", error: "Wallet not connected" });
        return null;
      }

      setTxState({ status: "pending" });

      try {
        // TODO: Build and sign list deploy
        await new Promise((resolve) => setTimeout(resolve, 2000));
        const mockHash = `mock-list-${Date.now()}`;
        setTxState({ status: "success", hash: mockHash });
        return mockHash;
      } catch (error) {
        const errorMessage =
          error instanceof Error ? error.message : "Listing failed";
        setTxState({ status: "error", error: errorMessage });
        return null;
      }
    },
    [publicKey]
  );

  const buyNft = useCallback(
    async (listingId: string, price: string): Promise<string | null> => {
      if (!publicKey) {
        setTxState({ status: "error", error: "Wallet not connected" });
        return null;
      }

      setTxState({ status: "pending" });

      try {
        // TODO: Build and sign buy deploy
        await new Promise((resolve) => setTimeout(resolve, 2000));
        const mockHash = `mock-buy-${Date.now()}`;
        setTxState({ status: "success", hash: mockHash });
        return mockHash;
      } catch (error) {
        const errorMessage =
          error instanceof Error ? error.message : "Purchase failed";
        setTxState({ status: "error", error: errorMessage });
        return null;
      }
    },
    [publicKey]
  );

  const cancelListing = useCallback(
    async (listingId: string): Promise<string | null> => {
      if (!publicKey) {
        setTxState({ status: "error", error: "Wallet not connected" });
        return null;
      }

      setTxState({ status: "pending" });

      try {
        // TODO: Build and sign cancel deploy
        await new Promise((resolve) => setTimeout(resolve, 2000));
        const mockHash = `mock-cancel-${Date.now()}`;
        setTxState({ status: "success", hash: mockHash });
        return mockHash;
      } catch (error) {
        const errorMessage =
          error instanceof Error ? error.message : "Cancel failed";
        setTxState({ status: "error", error: errorMessage });
        return null;
      }
    },
    [publicKey]
  );

  // ============ Auction Functions ============

  const getAllAuctions = useCallback(async (): Promise<Auction[]> => {
    if (!isConfigured) {
      return MOCK_AUCTIONS;
    }

    try {
      // TODO: Query contract for all auctions
      return MOCK_AUCTIONS;
    } catch (error) {
      console.error("Failed to fetch auctions:", error);
      return [];
    }
  }, [isConfigured]);

  const getAuctionById = useCallback(
    async (auctionId: string): Promise<Auction | null> => {
      if (!isConfigured) {
        return MOCK_AUCTIONS.find((a) => a.auctionId === auctionId) || null;
      }

      try {
        // TODO: Query contract for specific auction
        return MOCK_AUCTIONS.find((a) => a.auctionId === auctionId) || null;
      } catch (error) {
        console.error("Failed to fetch auction:", error);
        return null;
      }
    },
    [isConfigured]
  );

  const createAuction = useCallback(
    async (
      tokenId: string,
      startingPrice: string,
      duration: number // in seconds
    ): Promise<string | null> => {
      if (!publicKey) {
        setTxState({ status: "error", error: "Wallet not connected" });
        return null;
      }

      setTxState({ status: "pending" });

      try {
        // TODO: Build and sign auction deploy
        await new Promise((resolve) => setTimeout(resolve, 2000));
        const mockHash = `mock-auction-${Date.now()}`;
        setTxState({ status: "success", hash: mockHash });
        return mockHash;
      } catch (error) {
        const errorMessage =
          error instanceof Error ? error.message : "Auction creation failed";
        setTxState({ status: "error", error: errorMessage });
        return null;
      }
    },
    [publicKey]
  );

  const placeBid = useCallback(
    async (auctionId: string, amount: string): Promise<string | null> => {
      if (!publicKey) {
        setTxState({ status: "error", error: "Wallet not connected" });
        return null;
      }

      setTxState({ status: "pending" });

      try {
        // TODO: Build and sign bid deploy
        // Bid is automatically staked to earn rewards
        await new Promise((resolve) => setTimeout(resolve, 2000));
        const mockHash = `mock-bid-${Date.now()}`;
        setTxState({ status: "success", hash: mockHash });
        return mockHash;
      } catch (error) {
        const errorMessage =
          error instanceof Error ? error.message : "Bid failed";
        setTxState({ status: "error", error: errorMessage });
        return null;
      }
    },
    [publicKey]
  );

  const settleAuction = useCallback(
    async (auctionId: string): Promise<string | null> => {
      if (!publicKey) {
        setTxState({ status: "error", error: "Wallet not connected" });
        return null;
      }

      setTxState({ status: "pending" });

      try {
        // TODO: Build and sign settle deploy
        // Winner gets NFT, losers get bid + staking rewards
        await new Promise((resolve) => setTimeout(resolve, 2000));
        const mockHash = `mock-settle-${Date.now()}`;
        setTxState({ status: "success", hash: mockHash });
        return mockHash;
      } catch (error) {
        const errorMessage =
          error instanceof Error ? error.message : "Settlement failed";
        setTxState({ status: "error", error: errorMessage });
        return null;
      }
    },
    [publicKey]
  );

  const getAuctionBids = useCallback(
    async (auctionId: string): Promise<Bid[]> => {
      if (!isConfigured) {
        return MOCK_BIDS.filter((b) => b.auctionId === auctionId);
      }

      try {
        // TODO: Query contract get_auction_bids(auction_id)
        return MOCK_BIDS.filter((b) => b.auctionId === auctionId);
      } catch (error) {
        console.error("Failed to fetch auction bids:", error);
        return [];
      }
    },
    [isConfigured]
  );

  // Claim losing bid + rewards (returns withdrawal ID)
  const claimBid = useCallback(
    async (auctionId: string): Promise<string | null> => {
      if (!publicKey) {
        setTxState({ status: "error", error: "Wallet not connected" });
        return null;
      }

      setTxState({ status: "pending" });

      try {
        // TODO: Build and sign claim_bid deploy
        // Returns withdrawal_id for tracking unbonding
        await new Promise((resolve) => setTimeout(resolve, 2000));
        const mockWithdrawalId = `mock-withdrawal-${Date.now()}`;
        setTxState({ status: "success", hash: mockWithdrawalId });
        return mockWithdrawalId;
      } catch (error) {
        const errorMessage =
          error instanceof Error ? error.message : "Claim failed";
        setTxState({ status: "error", error: errorMessage });
        return null;
      }
    },
    [publicKey]
  );

  // Claim withdrawal after unbonding period
  const claimWithdrawal = useCallback(
    async (withdrawalId: string): Promise<string | null> => {
      if (!publicKey) {
        setTxState({ status: "error", error: "Wallet not connected" });
        return null;
      }

      setTxState({ status: "pending" });

      try {
        // TODO: Build and sign claim_withdrawal deploy
        await new Promise((resolve) => setTimeout(resolve, 2000));
        const mockHash = `mock-claim-${Date.now()}`;
        setTxState({ status: "success", hash: mockHash });
        return mockHash;
      } catch (error) {
        const errorMessage =
          error instanceof Error ? error.message : "Withdrawal claim failed";
        setTxState({ status: "error", error: errorMessage });
        return null;
      }
    },
    [publicKey]
  );

  // Get user's withdrawals
  const getUserWithdrawals = useCallback(
    async (userAddress: string): Promise<WithdrawalRequest[]> => {
      if (!isConfigured) {
        // Mock withdrawals for testing
        return [
          {
            id: "1",
            user: userAddress,
            amount: "6030000000000", // 6000 + 30 rewards
            requestTime: Date.now() - 3600000 * 10,
            claimableTime: Date.now() + 3600000 * 4, // 4h remaining
            claimed: false,
          },
        ];
      }

      try {
        // TODO: Query contract for user withdrawals
        return [];
      } catch (error) {
        console.error("Failed to fetch withdrawals:", error);
        return [];
      }
    },
    [isConfigured]
  );

  const resetTxState = useCallback(() => {
    setTxState({ status: "idle" });
  }, []);

  return {
    // State
    txState,
    isConfigured,
    contractAddresses: networkConfig.contracts,

    // NFT functions
    getAllNfts,
    getNftById,
    getNftsByOwner,
    mintNft,

    // Staking vault functions
    getVaultInfo,
    stakeToVault,
    compoundRewards,

    // Marketplace functions
    getAllListings,
    createListing,
    buyNft,
    cancelListing,

    // Auction functions
    getAllAuctions,
    getAuctionById,
    createAuction,
    placeBid,
    settleAuction,
    getAuctionBids,
    claimBid,

    // Withdrawal functions
    claimWithdrawal,
    getUserWithdrawals,

    // Utility
    resetTxState,
  };
}
