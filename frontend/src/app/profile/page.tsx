"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useWallet } from "@/providers/wallet-provider";
import { useContracts } from "@/hooks/use-contracts";
import { NftCard } from "@/components/nft-card";
import { AuctionCard } from "@/components/auction-card";
import {
  FrostNft,
  Listing,
  Auction,
  WithdrawalRequest,
  formatCspr,
  formatUnbondingTime,
  getWithdrawalStatus,
} from "@/types";

type Tab = "owned" | "listed" | "auctions" | "bids" | "withdrawals";

export default function ProfilePage() {
  const { isConnected, publicKey, truncatedAddress, balance } = useWallet();
  const {
    getAllNfts,
    getAllListings,
    getAllAuctions,
    getUserWithdrawals,
    claimWithdrawal,
    isConfigured,
    txState,
  } = useContracts();

  const [activeTab, setActiveTab] = useState<Tab>("owned");
  const [nfts, setNfts] = useState<FrostNft[]>([]);
  const [listings, setListings] = useState<Listing[]>([]);
  const [auctions, setAuctions] = useState<Auction[]>([]);
  const [withdrawals, setWithdrawals] = useState<WithdrawalRequest[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchData() {
      if (!isConnected || !publicKey) {
        setLoading(false);
        return;
      }

      setLoading(true);
      const [nftData, listingData, auctionData, withdrawalData] = await Promise.all([
        getAllNfts(),
        getAllListings(),
        getAllAuctions(),
        getUserWithdrawals(publicKey),
      ]);
      setNfts(nftData);
      setListings(listingData);
      setAuctions(auctionData);
      setWithdrawals(withdrawalData);
      setLoading(false);
    }
    fetchData();
  }, [isConnected, publicKey, getAllNfts, getAllListings, getAllAuctions, getUserWithdrawals]);

  const handleClaimWithdrawal = async (withdrawalId: string) => {
    await claimWithdrawal(withdrawalId);
    // Refresh withdrawals after claim
    if (publicKey) {
      const updated = await getUserWithdrawals(publicKey);
      setWithdrawals(updated);
    }
  };

  // For demo, show all NFTs as "owned" by current user
  const ownedNfts = nfts; // In production: nfts.filter(n => n.owner === publicKey)
  const myListings = listings.filter((l) => l.isActive); // In production: filter by seller
  const myAuctions = auctions.filter((a) => !a.isSettled); // In production: filter by seller
  const myBids = auctions.filter((a) => a.currentBidder && !a.isSettled); // In production: filter by bidder

  const getListingForNft = (tokenId: string) =>
    listings.find((l) => l.tokenId === tokenId && l.isActive);

  const getNftForAuction = (tokenId: string) =>
    nfts.find((n) => n.tokenId === tokenId);

  // Calculate totals
  const totalStaked = ownedNfts.reduce(
    (acc, n) => acc + Number(n.stakingVault.stakedCspr) / 1_000_000_000,
    0
  );
  const totalRewards = ownedNfts.reduce(
    (acc, n) => acc + Number(n.stakingVault.accumulatedRewards) / 1_000_000_000,
    0
  );

  if (!isConnected) {
    return (
      <div className="min-h-screen pt-24 pb-12 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto">
          <div className="text-center py-20">
            <div className="text-6xl mb-4">🔗</div>
            <h2 className="font-display text-2xl font-bold mb-2">
              Connect Your Wallet
            </h2>
            <p className="text-muted-foreground mb-6">
              Connect your wallet to view your NFTs, listings, and auction bids
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen pt-24 pb-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto">
        {/* Profile Header */}
        <div className="neon-card rounded-xl p-6 mb-8">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 rounded-full bg-gradient-to-br from-cyan-500 to-purple-500 flex items-center justify-center text-white text-2xl">
                ❄️
              </div>
              <div>
                <h1 className="font-display text-xl font-bold">
                  {truncatedAddress}
                </h1>
                <p className="text-muted-foreground text-sm font-mono">
                  {publicKey}
                </p>
              </div>
            </div>

            <div className="flex gap-4">
              <Link
                href="/create"
                className="neon-button-solid px-6 py-2 rounded-lg font-display text-sm tracking-wide"
              >
                CREATE NFT
              </Link>
            </div>
          </div>

          {/* Stats */}
          <div className="grid grid-cols-2 md:grid-cols-5 gap-4 mt-6 pt-6 border-t border-cyan-500/20">
            <div>
              <p className="text-2xl font-display font-bold">{balance || "0"}</p>
              <p className="text-xs text-muted-foreground">Wallet (CSPR)</p>
            </div>
            <div>
              <p className="text-2xl font-display font-bold neon-text">
                {ownedNfts.length}
              </p>
              <p className="text-xs text-muted-foreground">NFTs Owned</p>
            </div>
            <div>
              <p className="text-2xl font-display font-bold neon-text">
                {totalStaked.toFixed(0)}
              </p>
              <p className="text-xs text-muted-foreground">Total Staked</p>
            </div>
            <div>
              <p className="text-2xl font-display font-bold text-green-600">
                +{totalRewards.toFixed(2)}
              </p>
              <p className="text-xs text-muted-foreground">Rewards Earned</p>
            </div>
            <div>
              <p className="text-2xl font-display font-bold neon-text-magenta">
                {myAuctions.length}
              </p>
              <p className="text-xs text-muted-foreground">Active Auctions</p>
            </div>
          </div>
        </div>

        {/* Contract Status */}
        {!isConfigured && (
          <div className="mb-6 p-4 rounded-lg bg-yellow-500/10 border border-yellow-500/30">
            <p className="text-sm text-yellow-600">
              ⚠️ Contracts not configured. Showing mock data for UI testing.
            </p>
          </div>
        )}

        {/* Tabs */}
        <div className="flex gap-2 mb-6 overflow-x-auto pb-2">
          {[
            { id: "owned", label: "My NFTs", count: ownedNfts.length },
            { id: "listed", label: "Listed", count: myListings.length },
            { id: "auctions", label: "My Auctions", count: myAuctions.length },
            { id: "bids", label: "My Bids", count: myBids.length },
            { id: "withdrawals", label: "Withdrawals", count: withdrawals.filter(w => !w.claimed).length },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as Tab)}
              className={`px-4 py-2 rounded-lg font-display text-sm tracking-wide whitespace-nowrap transition-all ${
                activeTab === tab.id
                  ? "neon-button-solid"
                  : "neon-button"
              }`}
            >
              {tab.label.toUpperCase()} ({tab.count})
            </button>
          ))}
        </div>

        {/* Content */}
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
            {[...Array(4)].map((_, i) => (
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
        ) : (
          <>
            {/* Owned NFTs */}
            {activeTab === "owned" && (
              <>
                {ownedNfts.length === 0 ? (
                  <div className="text-center py-16">
                    <div className="text-6xl mb-4">❄️</div>
                    <h3 className="font-display text-xl font-semibold mb-2">
                      No NFTs Yet
                    </h3>
                    <p className="text-muted-foreground mb-6">
                      Create your first yield-bearing NFT!
                    </p>
                    <Link
                      href="/create"
                      className="neon-button-solid px-6 py-3 rounded-lg font-display text-sm tracking-wide inline-block"
                    >
                      CREATE NFT
                    </Link>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                    {ownedNfts.map((nft) => (
                      <NftCard
                        key={nft.tokenId}
                        nft={nft}
                        listing={getListingForNft(nft.tokenId)}
                      />
                    ))}
                  </div>
                )}
              </>
            )}

            {/* Listed NFTs */}
            {activeTab === "listed" && (
              <>
                {myListings.length === 0 ? (
                  <div className="text-center py-16">
                    <div className="text-6xl mb-4">🏷️</div>
                    <h3 className="font-display text-xl font-semibold mb-2">
                      No Listings
                    </h3>
                    <p className="text-muted-foreground">
                      You haven&apos;t listed any NFTs for sale yet.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                    {myListings.map((listing) => {
                      const nft = nfts.find((n) => n.tokenId === listing.tokenId);
                      return nft ? (
                        <NftCard key={listing.listingId} nft={nft} listing={listing} />
                      ) : null;
                    })}
                  </div>
                )}
              </>
            )}

            {/* My Auctions */}
            {activeTab === "auctions" && (
              <>
                {myAuctions.length === 0 ? (
                  <div className="text-center py-16">
                    <div className="text-6xl mb-4">🔨</div>
                    <h3 className="font-display text-xl font-semibold mb-2">
                      No Active Auctions
                    </h3>
                    <p className="text-muted-foreground">
                      You haven&apos;t created any auctions yet.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                    {myAuctions.map((auction) => (
                      <AuctionCard
                        key={auction.auctionId}
                        auction={auction}
                        nft={getNftForAuction(auction.tokenId)}
                      />
                    ))}
                  </div>
                )}
              </>
            )}

            {/* My Bids */}
            {activeTab === "bids" && (
              <>
                {myBids.length === 0 ? (
                  <div className="text-center py-16">
                    <div className="text-6xl mb-4">💰</div>
                    <h3 className="font-display text-xl font-semibold mb-2">
                      No Active Bids
                    </h3>
                    <p className="text-muted-foreground mb-6">
                      Explore auctions and place stake-to-bid offers!
                    </p>
                    <Link
                      href="/auctions"
                      className="neon-button-solid px-6 py-3 rounded-lg font-display text-sm tracking-wide inline-block"
                    >
                      VIEW AUCTIONS
                    </Link>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                    {myBids.map((auction) => (
                      <AuctionCard
                        key={auction.auctionId}
                        auction={auction}
                        nft={getNftForAuction(auction.tokenId)}
                      />
                    ))}
                  </div>
                )}
              </>
            )}

            {/* Withdrawals */}
            {activeTab === "withdrawals" && (
              <>
                {withdrawals.length === 0 ? (
                  <div className="text-center py-16">
                    <div className="text-6xl mb-4">📦</div>
                    <h3 className="font-display text-xl font-semibold mb-2">
                      No Withdrawals
                    </h3>
                    <p className="text-muted-foreground">
                      When you claim losing bids from auctions, they&apos;ll appear here
                      during the unbonding period.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {/* Explanation */}
                    <div className="neon-card rounded-xl p-4 mb-6">
                      <h3 className="font-display text-sm font-semibold mb-2">
                        About Withdrawals
                      </h3>
                      <p className="text-sm text-muted-foreground">
                        After claiming a losing bid, your CSPR goes through a 14-hour
                        unbonding period. Once ready, click &quot;Claim&quot; to receive your
                        bid + staking rewards.
                      </p>
                    </div>

                    {/* Pending Withdrawals */}
                    {withdrawals.filter(w => !w.claimed).map((withdrawal) => {
                      const status = getWithdrawalStatus(withdrawal);
                      return (
                        <div
                          key={withdrawal.id}
                          className={`neon-card rounded-xl p-5 ${
                            status === 'ready'
                              ? 'border-green-500/30'
                              : 'border-orange-500/30'
                          }`}
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                            <div>
                              <div className="flex items-center gap-2 mb-2">
                                <span
                                  className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                                    status === 'ready'
                                      ? 'bg-green-500/20 text-green-600'
                                      : 'bg-orange-500/20 text-orange-600'
                                  }`}
                                >
                                  {status === 'ready' ? 'READY TO CLAIM' : 'UNBONDING'}
                                </span>
                                <span className="text-xs text-muted-foreground">
                                  ID: {withdrawal.id}
                                </span>
                              </div>
                              <p className="text-2xl font-display font-bold neon-gradient-text">
                                {formatCspr(withdrawal.amount)} CSPR
                              </p>
                              <p className="text-sm text-muted-foreground mt-1">
                                {status === 'ready'
                                  ? 'Funds are ready to claim!'
                                  : formatUnbondingTime(withdrawal.claimableTime)}
                              </p>
                            </div>

                            {status === 'ready' ? (
                              <button
                                onClick={() => handleClaimWithdrawal(withdrawal.id)}
                                disabled={txState.status === 'pending'}
                                className="bg-green-500 hover:bg-green-600 text-white px-6 py-3 rounded-lg font-display text-sm tracking-wide transition-colors disabled:opacity-50"
                              >
                                CLAIM NOW
                              </button>
                            ) : (
                              <div className="text-right">
                                <p className="text-xs text-muted-foreground">
                                  Available at
                                </p>
                                <p className="text-sm font-mono">
                                  {new Date(withdrawal.claimableTime).toLocaleTimeString()}
                                </p>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}

                    {/* Claimed Withdrawals History */}
                    {withdrawals.filter(w => w.claimed).length > 0 && (
                      <div className="mt-8">
                        <h4 className="font-display text-sm font-semibold mb-4 text-muted-foreground">
                          CLAIMED WITHDRAWALS
                        </h4>
                        <div className="space-y-2">
                          {withdrawals.filter(w => w.claimed).map((withdrawal) => (
                            <div
                              key={withdrawal.id}
                              className="flex justify-between items-center bg-gray-500/5 rounded-lg p-3 text-sm"
                            >
                              <span className="text-muted-foreground">
                                Withdrawal #{withdrawal.id}
                              </span>
                              <span className="font-semibold">
                                {formatCspr(withdrawal.amount)} CSPR ✓
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}
