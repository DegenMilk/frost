"use client";

import Link from "next/link";
import { Auction, FrostNft, formatCspr, formatTimeRemaining } from "@/types";

interface AuctionCardProps {
  auction: Auction;
  nft?: FrostNft;
}

export function AuctionCard({ auction, nft }: AuctionCardProps) {
  const isEnded = auction.endTime < Date.now();
  const timeRemaining = formatTimeRemaining(auction.endTime);

  return (
    <Link href={`/nft/${auction.tokenId}?auction=${auction.auctionId}`}>
      <div className="neon-card rounded-xl overflow-hidden transition-all hover:scale-[1.02] cursor-pointer group">
        {/* Image */}
        <div className="aspect-square bg-gradient-to-br from-purple-500/10 to-magenta-500/10 relative overflow-hidden">
          {nft?.image ? (
            <div
              className="w-full h-full bg-cover bg-center"
              style={{ backgroundImage: `url(${nft.image})` }}
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center">
              <div className="text-6xl opacity-30">🔨</div>
            </div>
          )}

          {/* Time Remaining Badge */}
          <div
            className={`absolute top-3 left-3 backdrop-blur-sm rounded-full px-3 py-1 ${
              isEnded
                ? "bg-red-500/80"
                : auction.endTime - Date.now() < 3600000
                  ? "bg-orange-500/80"
                  : "bg-black/70"
            }`}
          >
            <span className="text-white text-xs font-semibold">
              {isEnded ? "Ended" : timeRemaining}
            </span>
          </div>

          {/* Staked Bids Badge */}
          {BigInt(auction.totalStakedBids) > 0 && (
            <div className="absolute top-3 right-3 bg-purple-500/80 backdrop-blur-sm rounded-full px-3 py-1 flex items-center gap-1.5">
              <span className="text-white text-xs">⚡</span>
              <span className="text-white text-xs font-mono">
                {formatCspr(auction.totalStakedBids)} staked
              </span>
            </div>
          )}
        </div>

        {/* Info */}
        <div className="p-4 space-y-3">
          <h3 className="font-display text-sm font-semibold tracking-wide truncate group-hover:neon-text-magenta transition-all">
            {nft?.name || `NFT #${auction.tokenId}`}
          </h3>

          {/* Bid Info */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs text-muted-foreground">
                {auction.currentBidder ? "Current Bid" : "Starting Price"}
              </span>
              <span className="font-display text-lg font-bold neon-gradient-text">
                {formatCspr(
                  auction.currentBidder
                    ? auction.currentBid
                    : auction.startingPrice
                )}{" "}
                CSPR
              </span>
            </div>

            {auction.currentBidder && (
              <div className="flex items-center justify-between text-xs">
                <span className="text-muted-foreground">Top Bidder</span>
                <span className="font-mono">{auction.currentBidder}</span>
              </div>
            )}
          </div>

          {/* Stake-to-Bid Info */}
          <div className="pt-2 border-t border-purple-500/10">
            <div className="flex items-center gap-2 text-xs text-purple-600">
              <span>⚡</span>
              <span>Bids earn staking rewards</span>
            </div>
          </div>
        </div>
      </div>
    </Link>
  );
}
