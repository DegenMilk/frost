"use client";

import { useState, useEffect } from "react";
import { AuctionCard } from "@/components/auction-card";
import { useContracts } from "@/hooks/use-contracts";
import { Auction, FrostNft } from "@/types";

type FilterOption = "active" | "ending-soon" | "ended";

export default function AuctionsPage() {
  const { getAllAuctions, getAllNfts, isConfigured } = useContracts();
  const [auctions, setAuctions] = useState<Auction[]>([]);
  const [nfts, setNfts] = useState<FrostNft[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterBy, setFilterBy] = useState<FilterOption>("active");

  useEffect(() => {
    async function fetchData() {
      setLoading(true);
      const [auctionData, nftData] = await Promise.all([
        getAllAuctions(),
        getAllNfts(),
      ]);
      setAuctions(auctionData);
      setNfts(nftData);
      setLoading(false);
    }
    fetchData();
  }, [getAllAuctions, getAllNfts]);

  const getNftForAuction = (tokenId: string) =>
    nfts.find((n) => n.tokenId === tokenId);

  const now = Date.now();
  const oneHour = 3600000;

  const filteredAuctions = auctions
    .filter((auction) => {
      switch (filterBy) {
        case "active":
          return auction.endTime > now && !auction.isSettled;
        case "ending-soon":
          return (
            auction.endTime > now &&
            auction.endTime - now < oneHour &&
            !auction.isSettled
          );
        case "ended":
          return auction.endTime <= now || auction.isSettled;
        default:
          return true;
      }
    })
    .sort((a, b) => {
      // Sort by end time (soonest first for active, most recent for ended)
      if (filterBy === "ended") {
        return b.endTime - a.endTime;
      }
      return a.endTime - b.endTime;
    });

  const activeCount = auctions.filter(
    (a) => a.endTime > now && !a.isSettled
  ).length;
  const endingSoonCount = auctions.filter(
    (a) => a.endTime > now && a.endTime - now < oneHour && !a.isSettled
  ).length;
  const totalStaked = auctions.reduce(
    (acc, a) => acc + Number(a.totalStakedBids) / 1_000_000_000,
    0
  );

  return (
    <div className="min-h-screen pt-24 pb-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <h1 className="font-display text-3xl font-bold tracking-wide neon-gradient-text">
            STAKE-TO-BID AUCTIONS
          </h1>
          <p className="text-muted-foreground mt-2">
            Place bids that earn staking rewards. Even losers win!
          </p>
        </div>

        {/* Contract Status Banner */}
        {!isConfigured && (
          <div className="mb-6 p-4 rounded-lg bg-yellow-500/10 border border-yellow-500/30">
            <p className="text-sm text-yellow-600">
              ⚠️ Contracts not configured. Showing mock data for UI testing.
            </p>
          </div>
        )}

        {/* How it Works */}
        <div className="mb-8 neon-card rounded-xl p-6">
          <h2 className="font-display text-lg font-semibold mb-4">
            How Stake-to-Bid Works
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
            <div className="flex items-start gap-3">
              <span className="text-2xl">1️⃣</span>
              <div>
                <p className="font-semibold text-cyan-600">Place a Bid</p>
                <p className="text-muted-foreground">
                  Your CSPR bid is automatically staked to a validator
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <span className="text-2xl">2️⃣</span>
              <div>
                <p className="font-semibold text-purple-600">Earn Rewards</p>
                <p className="text-muted-foreground">
                  Your bid earns staking rewards while the auction is active
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <span className="text-2xl">3️⃣</span>
              <div>
                <p className="font-semibold text-green-600">Win or Profit</p>
                <p className="text-muted-foreground">
                  Winner gets NFT, losers get bid + earned rewards back
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Filter Tabs */}
        <div className="mb-8 flex gap-2">
          <button
            onClick={() => setFilterBy("active")}
            className={`px-4 py-2 rounded-lg font-display text-sm tracking-wide transition-all ${
              filterBy === "active"
                ? "neon-button-solid"
                : "neon-button"
            }`}
          >
            ACTIVE ({activeCount})
          </button>
          <button
            onClick={() => setFilterBy("ending-soon")}
            className={`px-4 py-2 rounded-lg font-display text-sm tracking-wide transition-all ${
              filterBy === "ending-soon"
                ? "bg-orange-500 text-white"
                : "neon-button"
            }`}
          >
            ENDING SOON ({endingSoonCount})
          </button>
          <button
            onClick={() => setFilterBy("ended")}
            className={`px-4 py-2 rounded-lg font-display text-sm tracking-wide transition-all ${
              filterBy === "ended"
                ? "bg-gray-500 text-white"
                : "neon-button"
            }`}
          >
            ENDED
          </button>
        </div>

        {/* Auctions Grid */}
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {[...Array(6)].map((_, i) => (
              <div
                key={i}
                className="neon-card rounded-xl overflow-hidden animate-pulse"
              >
                <div className="aspect-square bg-purple-500/10" />
                <div className="p-4 space-y-3">
                  <div className="h-4 bg-purple-500/10 rounded w-3/4" />
                  <div className="h-6 bg-purple-500/10 rounded w-1/2" />
                </div>
              </div>
            ))}
          </div>
        ) : filteredAuctions.length === 0 ? (
          <div className="text-center py-16">
            <div className="text-6xl mb-4">🔨</div>
            <h3 className="font-display text-xl font-semibold mb-2">
              No Auctions Found
            </h3>
            <p className="text-muted-foreground">
              {filterBy === "active"
                ? "No active auctions right now. Check back soon!"
                : filterBy === "ending-soon"
                  ? "No auctions ending within the hour."
                  : "No ended auctions to show."}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredAuctions.map((auction) => (
              <AuctionCard
                key={auction.auctionId}
                auction={auction}
                nft={getNftForAuction(auction.tokenId)}
              />
            ))}
          </div>
        )}

        {/* Stats */}
        <div className="mt-12 grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="neon-card rounded-lg p-4 text-center">
            <p className="text-2xl font-display font-bold neon-text">
              {auctions.length}
            </p>
            <p className="text-xs text-muted-foreground mt-1">Total Auctions</p>
          </div>
          <div className="neon-card rounded-lg p-4 text-center">
            <p className="text-2xl font-display font-bold neon-text">
              {activeCount}
            </p>
            <p className="text-xs text-muted-foreground mt-1">Active</p>
          </div>
          <div className="neon-card rounded-lg p-4 text-center">
            <p className="text-2xl font-display font-bold neon-text-magenta">
              {totalStaked.toFixed(0)}
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              Total Staked (CSPR)
            </p>
          </div>
          <div className="neon-card rounded-lg p-4 text-center">
            <p className="text-2xl font-display font-bold text-green-600">
              ~{(totalStaked * 0.1).toFixed(0)}
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              Est. Rewards (CSPR)
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
