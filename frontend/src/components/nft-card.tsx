"use client";

import Link from "next/link";
import { FrostNft, Listing, formatCspr } from "@/types";

interface NftCardProps {
  nft: FrostNft;
  listing?: Listing;
  showVault?: boolean;
}

export function NftCard({ nft, listing, showVault = true }: NftCardProps) {
  const vaultTotal =
    BigInt(nft.stakingVault.stakedCspr) +
    BigInt(nft.stakingVault.accumulatedRewards);

  return (
    <Link href={`/nft/${nft.tokenId}`}>
      <div className="neon-card rounded-xl overflow-hidden transition-all hover:scale-[1.02] cursor-pointer group">
        {/* Image */}
        <div className="aspect-square bg-gradient-to-br from-cyan-500/10 to-purple-500/10 relative overflow-hidden">
          {nft.image ? (
            <div
              className="w-full h-full bg-cover bg-center"
              style={{ backgroundImage: `url(${nft.image})` }}
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center">
              <div className="text-6xl opacity-30">❄️</div>
            </div>
          )}

          {/* Staking Badge */}
          {showVault && BigInt(nft.stakingVault.stakedCspr) > 0 && (
            <div className="absolute top-3 right-3 bg-black/70 backdrop-blur-sm rounded-full px-3 py-1 flex items-center gap-1.5">
              <span className="text-cyan-400 text-xs">⚡</span>
              <span className="text-white text-xs font-mono">
                {formatCspr(vaultTotal.toString())} CSPR
              </span>
            </div>
          )}

          {/* Listed Price Badge */}
          {listing && listing.isActive && (
            <div className="absolute bottom-3 left-3 bg-cyan-500/90 backdrop-blur-sm rounded-full px-3 py-1">
              <span className="text-white text-sm font-semibold">
                {formatCspr(listing.price)} CSPR
              </span>
            </div>
          )}
        </div>

        {/* Info */}
        <div className="p-4 space-y-2">
          <h3 className="font-display text-sm font-semibold tracking-wide truncate group-hover:neon-text transition-all">
            {nft.name}
          </h3>

          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Owner: {nft.owner}</span>
            {nft.royaltyPercentage > 0 && (
              <span>{nft.royaltyPercentage / 100}% royalty</span>
            )}
          </div>

          {/* Vault Info */}
          {showVault && (
            <div className="pt-2 border-t border-cyan-500/10">
              <div className="flex items-center justify-between text-xs">
                <span className="text-muted-foreground">Staked</span>
                <span className="font-mono text-cyan-600">
                  {formatCspr(nft.stakingVault.stakedCspr)} CSPR
                </span>
              </div>
              {BigInt(nft.stakingVault.accumulatedRewards) > 0 && (
                <div className="flex items-center justify-between text-xs mt-1">
                  <span className="text-muted-foreground">Rewards</span>
                  <span className="font-mono text-green-600">
                    +{formatCspr(nft.stakingVault.accumulatedRewards)} CSPR
                  </span>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </Link>
  );
}
