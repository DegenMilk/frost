"use client";

import { useState, useEffect } from "react";
import { useParams, useSearchParams } from "next/navigation";
import Link from "next/link";
import { useWallet } from "@/providers/wallet-provider";
import { useContracts } from "@/hooks/use-contracts";
import {
  FrostNft,
  Listing,
  Auction,
  Bid,
  formatCspr,
  formatTimeRemaining,
  parseCsprToMotes,
  truncateAddress,
  calculateMinBid,
  estimateStakingRewards,
} from "@/types";

type ActionMode = "none" | "list" | "auction" | "bid" | "buy" | "stake";

export default function NftDetailPage() {
  const params = useParams();
  const searchParams = useSearchParams();
  const tokenId = params.id as string;
  const auctionIdParam = searchParams.get("auction");

  const { isConnected, publicKey } = useWallet();
  const {
    getNftById,
    getAllListings,
    getAllAuctions,
    getAuctionBids,
    buyNft,
    placeBid,
    createListing,
    createAuction,
    cancelListing,
    settleAuction,
    stakeToVault,
    compoundRewards,
    claimBid,
    txState,
    resetTxState,
  } = useContracts();

  const [nft, setNft] = useState<FrostNft | null>(null);
  const [listing, setListing] = useState<Listing | null>(null);
  const [auction, setAuction] = useState<Auction | null>(null);
  const [bids, setBids] = useState<Bid[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionMode, setActionMode] = useState<ActionMode>("none");

  // Form states
  const [listPrice, setListPrice] = useState("");
  const [bidAmount, setBidAmount] = useState("");
  const [auctionStartPrice, setAuctionStartPrice] = useState("");
  const [auctionReservePrice, setAuctionReservePrice] = useState("");
  const [auctionDuration, setAuctionDuration] = useState("24");
  const [stakeAmount, setStakeAmount] = useState("");

  // Calculate min bid for current auction
  const minBid = auction
    ? calculateMinBid(auction.currentBid, auction.startingPrice)
    : "0";

  // Check if user has a losing bid they can claim
  const userLosingBid = auction?.isSettled
    ? bids.find(
        (b) =>
          b.bidder === publicKey &&
          b.isActive &&
          !(b.bidder === auction.currentBidder && b.amount === auction.currentBid)
      )
    : null;

  useEffect(() => {
    async function fetchData() {
      setLoading(true);
      const [nftData, listings, auctions] = await Promise.all([
        getNftById(tokenId),
        getAllListings(),
        getAllAuctions(),
      ]);

      setNft(nftData);
      setListing(
        listings.find((l) => l.tokenId === tokenId && l.isActive) || null
      );

      const auctionData = auctionIdParam
        ? auctions.find((a) => a.auctionId === auctionIdParam)
        : auctions.find((a) => a.tokenId === tokenId && !a.isSettled);
      setAuction(auctionData || null);

      if (auctionData) {
        const bidData = await getAuctionBids(auctionData.auctionId);
        setBids(bidData);
      }

      setLoading(false);
    }
    fetchData();
  }, [tokenId, auctionIdParam, getNftById, getAllListings, getAllAuctions, getAuctionBids]);

  // Check ownership (for demo, always true)
  const isOwner = true; // In production: nft?.owner === publicKey

  // Auction status
  const isAuctionEnded = auction ? auction.endTime < Date.now() : false;
  const canSettle = isAuctionEnded && auction && !auction.isSettled;

  const handleBuy = async () => {
    if (!listing) return;
    await buyNft(listing.listingId, listing.price);
  };

  const handlePlaceBid = async () => {
    if (!auction || !bidAmount) return;
    await placeBid(auction.auctionId, parseCsprToMotes(bidAmount));
    setBidAmount("");
    setActionMode("none");
  };

  const handleCreateListing = async () => {
    if (!listPrice) return;
    await createListing(tokenId, parseCsprToMotes(listPrice));
    setListPrice("");
    setActionMode("none");
  };

  const handleCreateAuction = async () => {
    if (!auctionStartPrice) return;
    const durationSeconds = Number(auctionDuration) * 3600;
    await createAuction(
      tokenId,
      parseCsprToMotes(auctionStartPrice),
      durationSeconds
    );
    setAuctionStartPrice("");
    setActionMode("none");
  };

  const handleStake = async () => {
    if (!stakeAmount) return;
    await stakeToVault(tokenId, parseCsprToMotes(stakeAmount));
    setStakeAmount("");
    setActionMode("none");
  };

  const handleCompound = async () => {
    await compoundRewards(tokenId);
  };

  const handleSettle = async () => {
    if (!auction) return;
    await settleAuction(auction.auctionId);
  };

  const handleClaimBid = async () => {
    if (!auction) return;
    await claimBid(auction.auctionId);
  };

  if (loading) {
    return (
      <div className="min-h-screen pt-24 pb-12 px-4 sm:px-6 lg:px-8">
        <div className="max-w-6xl mx-auto">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            <div className="aspect-square rounded-xl bg-cyan-500/10 animate-pulse" />
            <div className="space-y-4">
              <div className="h-8 bg-cyan-500/10 rounded w-3/4 animate-pulse" />
              <div className="h-4 bg-cyan-500/10 rounded w-1/2 animate-pulse" />
              <div className="h-32 bg-cyan-500/10 rounded animate-pulse" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!nft) {
    return (
      <div className="min-h-screen pt-24 pb-12 px-4 sm:px-6 lg:px-8">
        <div className="max-w-6xl mx-auto text-center py-20">
          <div className="text-6xl mb-4">❄️</div>
          <h2 className="font-display text-2xl font-bold mb-2">NFT Not Found</h2>
          <p className="text-muted-foreground mb-6">
            This NFT doesn&apos;t exist or has been removed.
          </p>
          <Link
            href="/explore"
            className="neon-button px-6 py-3 rounded-lg font-display text-sm tracking-wide inline-block"
          >
            EXPLORE NFTS
          </Link>
        </div>
      </div>
    );
  }

  const vaultTotal =
    BigInt(nft.stakingVault.stakedCspr) +
    BigInt(nft.stakingVault.accumulatedRewards);

  return (
    <div className="min-h-screen pt-24 pb-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto">
        {/* Back Link */}
        <Link
          href="/explore"
          className="inline-flex items-center gap-2 text-muted-foreground hover:text-foreground mb-6 transition-colors"
        >
          ← Back to Explore
        </Link>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* Image */}
          <div className="space-y-4">
            <div className="aspect-square rounded-xl overflow-hidden bg-gradient-to-br from-cyan-500/10 to-purple-500/10 neon-card">
              {nft.image ? (
                <div
                  className="w-full h-full bg-cover bg-center"
                  style={{ backgroundImage: `url(${nft.image})` }}
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center">
                  <div className="text-8xl opacity-30">❄️</div>
                </div>
              )}
            </div>

            {/* Attributes */}
            {nft.attributes && nft.attributes.length > 0 && (
              <div className="neon-card rounded-xl p-4">
                <h3 className="font-display text-sm font-semibold mb-3">
                  ATTRIBUTES
                </h3>
                <div className="grid grid-cols-2 gap-2">
                  {nft.attributes.map((attr, i) => (
                    <div
                      key={i}
                      className="bg-cyan-500/10 rounded-lg p-3 text-center"
                    >
                      <p className="text-xs text-muted-foreground">
                        {attr.traitType}
                      </p>
                      <p className="font-semibold text-sm">{attr.value}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Details */}
          <div className="space-y-6">
            {/* Title & Owner */}
            <div>
              <h1 className="font-display text-3xl font-bold neon-gradient-text">
                {nft.name}
              </h1>
              <div className="flex items-center gap-4 mt-2 text-sm text-muted-foreground">
                <span>Owner: {truncateAddress(nft.owner)}</span>
                <span>•</span>
                <span>Royalty: {nft.royaltyPercentage / 100}%</span>
              </div>
            </div>

            {/* Description */}
            {nft.description && (
              <p className="text-muted-foreground">{nft.description}</p>
            )}

            {/* Staking Vault */}
            <div className="neon-card rounded-xl p-5">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <span className="text-xl">⚡</span>
                  <h3 className="font-display text-lg font-semibold">
                    Staking Vault
                  </h3>
                </div>
                {isOwner && BigInt(nft.stakingVault.accumulatedRewards) > 0 && (
                  <button
                    onClick={handleCompound}
                    disabled={txState.status === "pending"}
                    className="neon-button px-3 py-1.5 rounded-lg text-xs font-display tracking-wide"
                  >
                    COMPOUND
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-xs text-muted-foreground">Staked</p>
                  <p className="text-xl font-display font-bold neon-text">
                    {formatCspr(nft.stakingVault.stakedCspr)} CSPR
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Rewards</p>
                  <p className="text-xl font-display font-bold text-green-600">
                    +{formatCspr(nft.stakingVault.accumulatedRewards)} CSPR
                  </p>
                </div>
              </div>

              <div className="mt-4 pt-4 border-t border-cyan-500/20">
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Total Value</span>
                  <span className="font-semibold">
                    {formatCspr(vaultTotal.toString())} CSPR
                  </span>
                </div>
                <div className="flex justify-between text-sm mt-1">
                  <span className="text-muted-foreground">Est. APY</span>
                  <span className="font-semibold text-cyan-600">~10%</span>
                </div>
              </div>

              {isOwner && actionMode !== "stake" && (
                <button
                  onClick={() => setActionMode("stake")}
                  className="w-full mt-4 neon-button py-2 rounded-lg font-display text-sm tracking-wide"
                >
                  ADD TO VAULT
                </button>
              )}

              {actionMode === "stake" && (
                <div className="mt-4 pt-4 border-t border-cyan-500/20 space-y-3">
                  <input
                    type="number"
                    value={stakeAmount}
                    onChange={(e) => setStakeAmount(e.target.value)}
                    placeholder="Amount in CSPR"
                    className="w-full px-4 py-2 rounded-lg bg-white/80 border border-cyan-500/30 focus:border-cyan-500 focus:outline-none"
                  />
                  <div className="flex gap-2">
                    <button
                      onClick={handleStake}
                      disabled={!stakeAmount || txState.status === "pending"}
                      className="flex-1 neon-button-solid py-2 rounded-lg font-display text-sm tracking-wide disabled:opacity-50"
                    >
                      STAKE
                    </button>
                    <button
                      onClick={() => setActionMode("none")}
                      className="neon-button px-4 py-2 rounded-lg text-sm"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Auction Section */}
            {auction && (
              <div className="neon-card rounded-xl p-5 border-purple-500/30">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2">
                    <span className="text-xl">🔨</span>
                    <h3 className="font-display text-lg font-semibold">
                      Auction
                    </h3>
                  </div>
                  <span
                    className={`px-3 py-1 rounded-full text-xs font-semibold ${
                      isAuctionEnded
                        ? "bg-red-500/20 text-red-600"
                        : "bg-green-500/20 text-green-600"
                    }`}
                  >
                    {isAuctionEnded ? "ENDED" : formatTimeRemaining(auction.endTime)}
                  </span>
                </div>

                <div className="space-y-3">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">
                      {auction.currentBidder ? "Current Bid" : "Starting Price"}
                    </span>
                    <span className="text-2xl font-display font-bold neon-gradient-text">
                      {formatCspr(
                        auction.currentBidder
                          ? auction.currentBid
                          : auction.startingPrice
                      )}{" "}
                      CSPR
                    </span>
                  </div>

                  {/* Reserve Price Status */}
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Reserve Price</span>
                    <div className="text-right">
                      <span className="font-semibold">
                        {formatCspr(auction.reservePrice)} CSPR
                      </span>
                      {BigInt(auction.currentBid) >= BigInt(auction.reservePrice) ? (
                        <span className="ml-2 text-green-600 text-xs">✓ Met</span>
                      ) : (
                        <span className="ml-2 text-orange-500 text-xs">Not met</span>
                      )}
                    </div>
                  </div>

                  {auction.currentBidder && (
                    <div className="flex justify-between text-sm">
                      <span className="text-muted-foreground">Top Bidder</span>
                      <span className="font-mono">
                        {truncateAddress(auction.currentBidder)}
                      </span>
                    </div>
                  )}

                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Total Staked</span>
                    <span className="text-purple-600 font-semibold">
                      {formatCspr(auction.totalStakedBids)} CSPR
                    </span>
                  </div>
                </div>

                {/* Bid Actions */}
                {!isAuctionEnded && isConnected && (
                  <>
                    {actionMode !== "bid" ? (
                      <button
                        onClick={() => setActionMode("bid")}
                        className="w-full mt-4 neon-button-solid py-3 rounded-lg font-display text-sm tracking-wide"
                      >
                        PLACE BID
                      </button>
                    ) : (
                      <div className="mt-4 pt-4 border-t border-purple-500/20 space-y-3">
                        <div>
                          <label className="text-xs text-muted-foreground">
                            Minimum bid: {formatCspr(minBid)} CSPR (5% increment)
                          </label>
                          <input
                            type="number"
                            value={bidAmount}
                            onChange={(e) => setBidAmount(e.target.value)}
                            placeholder={`Min ${formatCspr(minBid)} CSPR`}
                            className="w-full mt-1 px-4 py-2 rounded-lg bg-white/80 border border-purple-500/30 focus:border-purple-500 focus:outline-none"
                          />
                        </div>
                        {bidAmount && (
                          <div className="bg-purple-500/10 rounded-lg p-3 text-xs">
                            <div className="flex justify-between">
                              <span className="text-muted-foreground">Your bid</span>
                              <span className="font-semibold">{bidAmount} CSPR</span>
                            </div>
                            <div className="flex justify-between mt-1">
                              <span className="text-muted-foreground">Est. rewards (24h)</span>
                              <span className="text-green-600">
                                +{formatCspr(estimateStakingRewards(parseCsprToMotes(bidAmount), 24 * 60 * 60 * 1000))} CSPR
                              </span>
                            </div>
                          </div>
                        )}
                        <p className="text-xs text-purple-600">
                          ⚡ Your bid will be staked and earn rewards while auction is active!
                        </p>
                        <div className="flex gap-2">
                          <button
                            onClick={handlePlaceBid}
                            disabled={!bidAmount || txState.status === "pending"}
                            className="flex-1 bg-purple-500 hover:bg-purple-600 text-white py-2 rounded-lg font-display text-sm tracking-wide disabled:opacity-50 transition-colors"
                          >
                            PLACE BID
                          </button>
                          <button
                            onClick={() => setActionMode("none")}
                            className="neon-button px-4 py-2 rounded-lg text-sm"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}
                  </>
                )}

                {/* Settle Button */}
                {canSettle && (
                  <button
                    onClick={handleSettle}
                    disabled={txState.status === "pending"}
                    className="w-full mt-4 bg-green-500 hover:bg-green-600 text-white py-3 rounded-lg font-display text-sm tracking-wide transition-colors disabled:opacity-50"
                  >
                    SETTLE AUCTION
                  </button>
                )}

                {/* Claim Button for Losing Bidders */}
                {userLosingBid && (
                  <div className="mt-4 p-4 rounded-lg bg-green-500/10 border border-green-500/30">
                    <h4 className="text-sm font-semibold text-green-600 mb-2">
                      You can claim your bid!
                    </h4>
                    <div className="flex justify-between text-sm mb-3">
                      <span>Your bid + rewards:</span>
                      <span className="font-semibold">
                        {formatCspr(
                          (BigInt(userLosingBid.amount) + BigInt(userLosingBid.accumulatedRewards)).toString()
                        )} CSPR
                      </span>
                    </div>
                    <button
                      onClick={handleClaimBid}
                      disabled={txState.status === "pending"}
                      className="w-full bg-green-500 hover:bg-green-600 text-white py-2 rounded-lg font-display text-sm tracking-wide transition-colors disabled:opacity-50"
                    >
                      CLAIM BID + REWARDS
                    </button>
                    <p className="text-xs text-muted-foreground mt-2">
                      Note: 14h unbonding period before funds are available
                    </p>
                  </div>
                )}

                {/* Bid History */}
                {bids.length > 0 && (
                  <div className="mt-4 pt-4 border-t border-purple-500/20">
                    <h4 className="text-sm font-semibold mb-2">Bid History ({bids.length})</h4>
                    <div className="space-y-2 max-h-48 overflow-y-auto">
                      {bids
                        .sort((a, b) => Number(b.amount) - Number(a.amount))
                        .map((bid, i) => {
                          const isWinner = bid.bidder === auction?.currentBidder &&
                                          bid.amount === auction?.currentBid;
                          const isUserBid = bid.bidder === publicKey;
                          return (
                            <div
                              key={i}
                              className={`flex justify-between items-center text-sm rounded-lg p-2 ${
                                isWinner
                                  ? "bg-green-500/10 border border-green-500/20"
                                  : isUserBid
                                    ? "bg-cyan-500/10 border border-cyan-500/20"
                                    : "bg-purple-500/5"
                              }`}
                            >
                              <div className="flex items-center gap-2">
                                {isWinner && <span className="text-green-600">👑</span>}
                                <span className="font-mono text-xs">
                                  {truncateAddress(bid.bidder)}
                                  {isUserBid && " (you)"}
                                </span>
                              </div>
                              <div className="text-right">
                                <span className="font-semibold">
                                  {formatCspr(bid.amount)} CSPR
                                </span>
                                <span className="text-green-600 text-xs ml-2">
                                  +{formatCspr(bid.accumulatedRewards)}
                                </span>
                              </div>
                            </div>
                          );
                        })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Listing Section */}
            {listing && !auction && (
              <div className="neon-card rounded-xl p-5">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="font-display text-lg font-semibold">
                    For Sale
                  </h3>
                  <span className="text-2xl font-display font-bold neon-gradient-text">
                    {formatCspr(listing.price)} CSPR
                  </span>
                </div>

                {isConnected && !isOwner && (
                  <button
                    onClick={handleBuy}
                    disabled={txState.status === "pending"}
                    className="w-full neon-button-solid py-3 rounded-lg font-display text-sm tracking-wide disabled:opacity-50"
                  >
                    BUY NOW
                  </button>
                )}

                {isOwner && (
                  <button
                    onClick={() => cancelListing(listing.listingId)}
                    disabled={txState.status === "pending"}
                    className="w-full neon-button py-3 rounded-lg font-display text-sm tracking-wide text-red-500 border-red-500/30 hover:bg-red-500/10"
                  >
                    CANCEL LISTING
                  </button>
                )}
              </div>
            )}

            {/* Owner Actions */}
            {isOwner && !listing && !auction && (
              <div className="neon-card rounded-xl p-5">
                <h3 className="font-display text-sm font-semibold mb-4">
                  SELL THIS NFT
                </h3>

                {actionMode === "none" && (
                  <div className="flex gap-3">
                    <button
                      onClick={() => setActionMode("list")}
                      className="flex-1 neon-button py-3 rounded-lg font-display text-sm tracking-wide"
                    >
                      LIST FOR SALE
                    </button>
                    <button
                      onClick={() => setActionMode("auction")}
                      className="flex-1 neon-button py-3 rounded-lg font-display text-sm tracking-wide"
                    >
                      START AUCTION
                    </button>
                  </div>
                )}

                {actionMode === "list" && (
                  <div className="space-y-3">
                    <input
                      type="number"
                      value={listPrice}
                      onChange={(e) => setListPrice(e.target.value)}
                      placeholder="Price in CSPR"
                      className="w-full px-4 py-2 rounded-lg bg-white/80 border border-cyan-500/30 focus:border-cyan-500 focus:outline-none"
                    />
                    <div className="flex gap-2">
                      <button
                        onClick={handleCreateListing}
                        disabled={!listPrice || txState.status === "pending"}
                        className="flex-1 neon-button-solid py-2 rounded-lg font-display text-sm tracking-wide disabled:opacity-50"
                      >
                        CREATE LISTING
                      </button>
                      <button
                        onClick={() => setActionMode("none")}
                        className="neon-button px-4 py-2 rounded-lg text-sm"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}

                {actionMode === "auction" && (
                  <div className="space-y-3">
                    <div>
                      <label className="text-xs text-muted-foreground">Starting Price</label>
                      <input
                        type="number"
                        value={auctionStartPrice}
                        onChange={(e) => setAuctionStartPrice(e.target.value)}
                        placeholder="Starting price in CSPR"
                        className="w-full mt-1 px-4 py-2 rounded-lg bg-white/80 border border-cyan-500/30 focus:border-cyan-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-muted-foreground">Reserve Price (minimum to sell)</label>
                      <input
                        type="number"
                        value={auctionReservePrice}
                        onChange={(e) => setAuctionReservePrice(e.target.value)}
                        placeholder="Reserve price in CSPR"
                        className="w-full mt-1 px-4 py-2 rounded-lg bg-white/80 border border-cyan-500/30 focus:border-cyan-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-muted-foreground">Duration</label>
                      <select
                        value={auctionDuration}
                        onChange={(e) => setAuctionDuration(e.target.value)}
                        className="w-full mt-1 px-4 py-2 rounded-lg bg-white/80 border border-cyan-500/30 focus:border-cyan-500 focus:outline-none cursor-pointer"
                      >
                        <option value="1">1 hour</option>
                        <option value="6">6 hours</option>
                        <option value="12">12 hours</option>
                        <option value="24">24 hours</option>
                        <option value="72">3 days</option>
                        <option value="168">7 days</option>
                      </select>
                    </div>
                    <div className="bg-purple-500/10 rounded-lg p-3 text-xs space-y-1">
                      <p className="text-purple-600 font-semibold">
                        ⚡ Stake-to-Bid Auction
                      </p>
                      <p className="text-muted-foreground">
                        All bids are automatically staked and earn rewards.
                        Losers get their bid + rewards back!
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <button
                        onClick={handleCreateAuction}
                        disabled={
                          !auctionStartPrice || !auctionReservePrice || txState.status === "pending"
                        }
                        className="flex-1 neon-button-solid py-2 rounded-lg font-display text-sm tracking-wide disabled:opacity-50"
                      >
                        START AUCTION
                      </button>
                      <button
                        onClick={() => setActionMode("none")}
                        className="neon-button px-4 py-2 rounded-lg text-sm"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Transaction Status */}
            {txState.status !== "idle" && (
              <div
                className={`p-4 rounded-lg ${
                  txState.status === "pending"
                    ? "bg-cyan-500/10 border border-cyan-500/30"
                    : txState.status === "success"
                      ? "bg-green-500/10 border border-green-500/30"
                      : "bg-red-500/10 border border-red-500/30"
                }`}
              >
                {txState.status === "pending" && (
                  <p className="text-sm text-cyan-600">
                    ⏳ Processing... Please confirm in your wallet.
                  </p>
                )}
                {txState.status === "success" && (
                  <div>
                    <p className="text-sm text-green-600 font-semibold">
                      ✅ Transaction Successful!
                    </p>
                    <p className="text-xs text-muted-foreground mt-1">
                      TX: {txState.hash}
                    </p>
                  </div>
                )}
                {txState.status === "error" && (
                  <p className="text-sm text-red-600">❌ {txState.error}</p>
                )}
              </div>
            )}

            {/* Connect Wallet CTA */}
            {!isConnected && (
              <div className="neon-card rounded-xl p-5 text-center">
                <p className="text-muted-foreground mb-4">
                  Connect your wallet to buy, bid, or sell NFTs
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
