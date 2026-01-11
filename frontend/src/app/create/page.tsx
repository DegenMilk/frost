"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useWallet } from "@/providers/wallet-provider";
import { useContracts } from "@/hooks/use-contracts";
import { parseCsprToMotes } from "@/types";

export default function CreatePage() {
  const router = useRouter();
  const { isConnected, publicKey } = useWallet();
  const { mintNft, txState, resetTxState, isConfigured } = useContracts();

  const [formData, setFormData] = useState({
    name: "",
    description: "",
    image: "",
    royaltyPercentage: "5",
    initialStake: "100",
  });

  const [imagePreview, setImagePreview] = useState<string | null>(null);

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
  ) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));

    if (name === "image" && value) {
      setImagePreview(value);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!isConnected) {
      alert("Please connect your wallet first");
      return;
    }

    const hash = await mintNft(
      formData.name,
      formData.description,
      formData.image,
      Number(formData.royaltyPercentage) * 100, // Convert to basis points
      parseCsprToMotes(formData.initialStake)
    );

    if (hash) {
      // Redirect to profile after successful mint
      setTimeout(() => {
        router.push("/profile");
      }, 2000);
    }
  };

  return (
    <div className="min-h-screen pt-24 pb-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-2xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <h1 className="font-display text-3xl font-bold tracking-wide neon-gradient-text">
            CREATE NFT
          </h1>
          <p className="text-muted-foreground mt-2">
            Mint a new yield-bearing NFT with an attached staking vault
          </p>
        </div>

        {/* Contract Status Banner */}
        {!isConfigured && (
          <div className="mb-6 p-4 rounded-lg bg-yellow-500/10 border border-yellow-500/30">
            <p className="text-sm text-yellow-600">
              ⚠️ Contracts not configured. Minting will be simulated for UI
              testing.
            </p>
          </div>
        )}

        {/* Not Connected Warning */}
        {!isConnected && (
          <div className="mb-6 p-4 rounded-lg bg-cyan-500/10 border border-cyan-500/30">
            <p className="text-sm text-cyan-600">
              Please connect your wallet to create an NFT.
            </p>
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="neon-card rounded-xl p-6 space-y-6">
            {/* Name */}
            <div>
              <label className="block text-sm font-semibold mb-2">
                NFT Name *
              </label>
              <input
                type="text"
                name="name"
                value={formData.name}
                onChange={handleChange}
                required
                placeholder="e.g., Frozen Aurora #1"
                className="w-full px-4 py-3 rounded-lg bg-white/80 border border-cyan-500/30 focus:border-cyan-500 focus:outline-none focus:ring-2 focus:ring-cyan-500/20 transition-all"
              />
            </div>

            {/* Description */}
            <div>
              <label className="block text-sm font-semibold mb-2">
                Description
              </label>
              <textarea
                name="description"
                value={formData.description}
                onChange={handleChange}
                rows={4}
                placeholder="Describe your NFT..."
                className="w-full px-4 py-3 rounded-lg bg-white/80 border border-cyan-500/30 focus:border-cyan-500 focus:outline-none focus:ring-2 focus:ring-cyan-500/20 transition-all resize-none"
              />
            </div>

            {/* Image URL */}
            <div>
              <label className="block text-sm font-semibold mb-2">
                Image URL *
              </label>
              <input
                type="url"
                name="image"
                value={formData.image}
                onChange={handleChange}
                required
                placeholder="https://..."
                className="w-full px-4 py-3 rounded-lg bg-white/80 border border-cyan-500/30 focus:border-cyan-500 focus:outline-none focus:ring-2 focus:ring-cyan-500/20 transition-all"
              />
              {imagePreview && (
                <div className="mt-3 aspect-square max-w-[200px] rounded-lg overflow-hidden bg-cyan-500/10">
                  <img
                    src={imagePreview}
                    alt="Preview"
                    className="w-full h-full object-cover"
                    onError={() => setImagePreview(null)}
                  />
                </div>
              )}
            </div>

            {/* Royalty */}
            <div>
              <label className="block text-sm font-semibold mb-2">
                Royalty Percentage
              </label>
              <div className="flex items-center gap-3">
                <input
                  type="range"
                  name="royaltyPercentage"
                  value={formData.royaltyPercentage}
                  onChange={handleChange}
                  min="0"
                  max="15"
                  step="0.5"
                  className="flex-1 accent-cyan-500"
                />
                <span className="w-16 text-center font-mono text-lg">
                  {formData.royaltyPercentage}%
                </span>
              </div>
              <p className="text-xs text-muted-foreground mt-1">
                You&apos;ll receive this percentage on every future sale
              </p>
            </div>
          </div>

          {/* Staking Vault Section */}
          <div className="neon-card rounded-xl p-6 space-y-4">
            <div className="flex items-center gap-2">
              <span className="text-xl">⚡</span>
              <h2 className="font-display text-lg font-semibold">
                Initial Staking Vault
              </h2>
            </div>

            <p className="text-sm text-muted-foreground">
              Every Frost NFT comes with an attached staking vault. The staked
              CSPR earns rewards that transfer with the NFT.
            </p>

            <div>
              <label className="block text-sm font-semibold mb-2">
                Initial Stake Amount (CSPR)
              </label>
              <input
                type="number"
                name="initialStake"
                value={formData.initialStake}
                onChange={handleChange}
                min="0"
                step="10"
                placeholder="100"
                className="w-full px-4 py-3 rounded-lg bg-white/80 border border-cyan-500/30 focus:border-cyan-500 focus:outline-none focus:ring-2 focus:ring-cyan-500/20 transition-all"
              />
              <p className="text-xs text-muted-foreground mt-1">
                This CSPR will be staked to the vault at mint time
              </p>
            </div>

            {Number(formData.initialStake) > 0 && (
              <div className="bg-cyan-500/10 rounded-lg p-4">
                <div className="flex justify-between text-sm">
                  <span>Estimated APY</span>
                  <span className="font-semibold text-cyan-600">~10%</span>
                </div>
                <div className="flex justify-between text-sm mt-1">
                  <span>Yearly Rewards</span>
                  <span className="font-semibold text-green-600">
                    ~{(Number(formData.initialStake) * 0.1).toFixed(2)} CSPR
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Cost Summary */}
          <div className="neon-card rounded-xl p-6">
            <h3 className="font-display text-sm font-semibold mb-3">
              COST SUMMARY
            </h3>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Minting Fee</span>
                <span>~5 CSPR</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Initial Stake</span>
                <span>{formData.initialStake || 0} CSPR</span>
              </div>
              <div className="flex justify-between font-semibold pt-2 border-t border-cyan-500/20">
                <span>Total</span>
                <span className="neon-text">
                  ~{(5 + Number(formData.initialStake || 0)).toFixed(0)} CSPR
                </span>
              </div>
            </div>
          </div>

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
                  ⏳ Minting your NFT... Please confirm in your wallet.
                </p>
              )}
              {txState.status === "success" && (
                <div>
                  <p className="text-sm text-green-600 font-semibold">
                    ✅ NFT Minted Successfully!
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

          {/* Submit Button */}
          <button
            type="submit"
            disabled={
              !isConnected ||
              !formData.name ||
              !formData.image ||
              txState.status === "pending"
            }
            className="w-full neon-button-solid py-4 rounded-lg font-display text-sm tracking-wide disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {txState.status === "pending"
              ? "MINTING..."
              : `CREATE NFT${Number(formData.initialStake) > 0 ? " WITH VAULT" : ""}`}
          </button>
        </form>
      </div>
    </div>
  );
}
