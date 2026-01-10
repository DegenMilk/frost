"use client";

import { useState, useEffect } from "react";
import { NftCard } from "@/components/nft-card";
import { useContracts } from "@/hooks/use-contracts";
import { FrostNft, Listing } from "@/types";

type SortOption = "recent" | "price-low" | "price-high" | "rewards";
type FilterOption = "all" | "listed" | "staked";

export default function ExplorePage() {
  const { getAllNfts, getAllListings, isConfigured } = useContracts();
  const [nfts, setNfts] = useState<FrostNft[]>([]);
  const [listings, setListings] = useState<Listing[]>([]);
  const [loading, setLoading] = useState(true);
  const [sortBy, setSortBy] = useState<SortOption>("recent");
  const [filterBy, setFilterBy] = useState<FilterOption>("all");
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    async function fetchData() {
      setLoading(true);
      const [nftData, listingData] = await Promise.all([
        getAllNfts(),
        getAllListings(),
      ]);
      setNfts(nftData);
      setListings(listingData);
      setLoading(false);
    }
    fetchData();
  }, [getAllNfts, getAllListings]);

  // Get listing for an NFT
  const getListingForNft = (tokenId: string) =>
    listings.find((l) => l.tokenId === tokenId && l.isActive);

  // Filter and sort NFTs
  const filteredNfts = nfts
    .filter((nft) => {
      // Search filter
      if (searchQuery) {
        const query = searchQuery.toLowerCase();
        if (
          !nft.name.toLowerCase().includes(query) &&
          !nft.description.toLowerCase().includes(query)
        ) {
          return false;
        }
      }

      // Category filter
      if (filterBy === "listed") {
        return !!getListingForNft(nft.tokenId);
      }
      if (filterBy === "staked") {
        return BigInt(nft.stakingVault.stakedCspr) > 0;
      }

      return true;
    })
    .sort((a, b) => {
      switch (sortBy) {
        case "recent":
          return b.createdAt - a.createdAt;
        case "price-low": {
          const aListing = getListingForNft(a.tokenId);
          const bListing = getListingForNft(b.tokenId);
          if (!aListing && !bListing) return 0;
          if (!aListing) return 1;
          if (!bListing) return -1;
          return Number(BigInt(aListing.price) - BigInt(bListing.price));
        }
        case "price-high": {
          const aListing = getListingForNft(a.tokenId);
          const bListing = getListingForNft(b.tokenId);
          if (!aListing && !bListing) return 0;
          if (!aListing) return 1;
          if (!bListing) return -1;
          return Number(BigInt(bListing.price) - BigInt(aListing.price));
        }
        case "rewards": {
          const aRewards = BigInt(a.stakingVault.accumulatedRewards);
          const bRewards = BigInt(b.stakingVault.accumulatedRewards);
          return Number(bRewards - aRewards);
        }
        default:
          return 0;
      }
    });

  return (
    <div className="min-h-screen pt-24 pb-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <h1 className="font-display text-3xl font-bold tracking-wide neon-gradient-text">
            EXPLORE NFTS
          </h1>
          <p className="text-muted-foreground mt-2">
            Discover yield-bearing NFTs with attached staking vaults
          </p>
        </div>

        {/* Contract Status Banner */}
        {!isConfigured && (
          <div className="mb-6 p-4 rounded-lg bg-yellow-500/10 border border-yellow-500/30">
            <p className="text-sm text-yellow-600">
              ⚠️ Contracts not configured. Showing mock data for UI testing.
              Set contract addresses in environment variables.
            </p>
          </div>
        )}

        {/* Filters & Search */}
        <div className="mb-8 flex flex-col sm:flex-row gap-4">
          {/* Search */}
          <div className="flex-1 relative">
            <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3">
              <svg className="h-4 w-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
            </div>
            <input
              type="text"
              placeholder="Search NFTs..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white border border-gray-200 text-foreground text-sm focus:border-cyan-500 focus:outline-none focus:ring-2 focus:ring-cyan-500/20 transition-all hover:border-gray-300"
            />
          </div>

          {/* Filter */}
          <div className="relative">
            <select
              value={filterBy}
              onChange={(e) => setFilterBy(e.target.value as FilterOption)}
              className="appearance-none w-full sm:w-auto px-4 py-2.5 pr-10 rounded-xl bg-white border border-gray-200 text-foreground font-medium text-sm focus:border-cyan-500 focus:outline-none focus:ring-2 focus:ring-cyan-500/20 cursor-pointer transition-all hover:border-gray-300"
            >
              <option value="all">All NFTs</option>
              <option value="listed">For Sale</option>
              <option value="staked">With Staked CSPR</option>
            </select>
            <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-3">
              <svg className="h-4 w-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
              </svg>
            </div>
          </div>

          {/* Sort */}
          <div className="relative">
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              className="appearance-none w-full sm:w-auto px-4 py-2.5 pr-10 rounded-xl bg-white border border-gray-200 text-foreground font-medium text-sm focus:border-cyan-500 focus:outline-none focus:ring-2 focus:ring-cyan-500/20 cursor-pointer transition-all hover:border-gray-300"
            >
              <option value="recent">Most Recent</option>
              <option value="price-low">Price: Low to High</option>
              <option value="price-high">Price: High to Low</option>
              <option value="rewards">Highest Rewards</option>
            </select>
            <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-3">
              <svg className="h-4 w-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
              </svg>
            </div>
          </div>
        </div>

        {/* NFT Grid */}
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
            {[...Array(8)].map((_, i) => (
              <div
                key={i}
                className="neon-card rounded-xl overflow-hidden animate-pulse"
              >
                <div className="aspect-square bg-cyan-500/10" />
                <div className="p-4 space-y-3">
                  <div className="h-4 bg-cyan-500/10 rounded w-3/4" />
                  <div className="h-3 bg-cyan-500/10 rounded w-1/2" />
                </div>
              </div>
            ))}
          </div>
        ) : filteredNfts.length === 0 ? (
          <div className="text-center py-16">
            <div className="text-6xl mb-4">❄️</div>
            <h3 className="font-display text-xl font-semibold mb-2">
              No NFTs Found
            </h3>
            <p className="text-muted-foreground">
              {searchQuery
                ? "Try a different search term"
                : "Be the first to mint an NFT!"}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
            {filteredNfts.map((nft) => (
              <NftCard
                key={nft.tokenId}
                nft={nft}
                listing={getListingForNft(nft.tokenId)}
              />
            ))}
          </div>
        )}

        {/* Stats */}
        <div className="mt-12 grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="neon-card rounded-lg p-4 text-center">
            <p className="text-2xl font-display font-bold neon-text">
              {nfts.length}
            </p>
            <p className="text-xs text-muted-foreground mt-1">Total NFTs</p>
          </div>
          <div className="neon-card rounded-lg p-4 text-center">
            <p className="text-2xl font-display font-bold neon-text">
              {listings.filter((l) => l.isActive).length}
            </p>
            <p className="text-xs text-muted-foreground mt-1">Listed</p>
          </div>
          <div className="neon-card rounded-lg p-4 text-center">
            <p className="text-2xl font-display font-bold neon-text">
              {nfts.filter((n) => BigInt(n.stakingVault.stakedCspr) > 0).length}
            </p>
            <p className="text-xs text-muted-foreground mt-1">Staking</p>
          </div>
          <div className="neon-card rounded-lg p-4 text-center">
            <p className="text-2xl font-display font-bold neon-text-magenta">
              {(
                nfts.reduce(
                  (acc, n) =>
                    acc +
                    Number(n.stakingVault.accumulatedRewards) / 1_000_000_000,
                  0
                )
              ).toFixed(0)}
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              Total Rewards (CSPR)
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
