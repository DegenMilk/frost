"use client";

import { useState, useRef, useEffect } from "react";
import { useWallet } from "@/providers/wallet-provider";
import { toast } from "sonner";

const walletDisplayNames: Record<string, string> = {
  "casper-wallet": "Casper Wallet",
  "casper-signer": "Casper Signer",
  "metamask-snap": "MetaMask (Casper Snap)",
};

const LOCALNET_EXPLORER_URL = "http://localhost:8080";

export function ConnectButton() {
  const {
    isConnected,
    isConnecting,
    truncatedAddress,
    balance,
    walletType,
    error,
    hasWalletExtension,
    availableWallets,
    connect,
    disconnect,
    publicKey,
    network,
    refreshBalance,
  } = useWallet();

  const [isOpen, setIsOpen] = useState(false);
  const [showWalletSelect, setShowWalletSelect] = useState(false);
  const [copied, setCopied] = useState(false);
  const [isDripping, setIsDripping] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
        setShowWalletSelect(false);
      }
    }

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleCopyAddress = async () => {
    if (publicKey) {
      await navigator.clipboard.writeText(publicKey);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleConnect = async (type?: "casper-signer" | "casper-wallet" | "metamask-snap" | null) => {
    setShowWalletSelect(false);
    await connect(type);
  };

  const handleFaucetDrip = async () => {
    if (!publicKey || isDripping) return;

    setIsDripping(true);
    try {
      const response = await fetch("/api/faucet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ publicKey, amount: 1000 }),
      });

      const data = await response.json();

      if (data.success) {
        toast.success("Faucet drip successful!", {
          description: `Received ${data.amount} CSPR`,
          action: {
            label: "View TX",
            onClick: () => window.open(`${LOCALNET_EXPLORER_URL}/deploy/${data.deployHash}`, "_blank"),
          },
        });
        // Refresh balance after a short delay
        setTimeout(() => refreshBalance(), 2000);
      } else {
        toast.error("Faucet drip failed", {
          description: data.error || "Unknown error",
        });
      }
    } catch {
      toast.error("Faucet drip failed", {
        description: "Could not connect to faucet",
      });
    } finally {
      setIsDripping(false);
    }
  };

  if (!hasWalletExtension) {
    return (
      <div className="relative" ref={dropdownRef}>
        <button
          onClick={() => setIsOpen(!isOpen)}
          className="neon-button px-6 py-2.5 rounded-lg font-display text-sm tracking-wide"
        >
          INSTALL WALLET ▾
        </button>

        {isOpen && (
          <div className="absolute right-0 mt-2 w-72 rounded-xl border border-gray-200 bg-white p-3 shadow-lg z-50">
            <p className="text-sm text-muted-foreground mb-3 px-1">
              No Casper wallet detected. Install one:
            </p>
            <a
              href="https://www.casperwallet.io/"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm text-foreground hover:bg-cyan-50 transition-colors"
            >
              <span className="text-cyan-600">→</span> Casper Wallet
            </a>
            <a
              href="https://chrome.google.com/webstore/detail/casper-signer/djhndpllfiibmcdbnmaaahkhchcoijce"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm text-foreground hover:bg-cyan-50 transition-colors"
            >
              <span className="text-cyan-600">→</span> Casper Signer
            </a>
            <a
              href="https://metamask.io/download/"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm text-foreground hover:bg-cyan-50 transition-colors"
            >
              <span className="text-cyan-600">→</span> MetaMask (with Casper Snap)
            </a>
          </div>
        )}
      </div>
    );
  }

  if (isConnected) {
    return (
      <div className="relative" ref={dropdownRef}>
        <button
          onClick={() => setIsOpen(!isOpen)}
          className="neon-button px-4 py-2.5 rounded-lg font-display text-sm tracking-wide flex items-center gap-2"
        >
          {balance && (
            <span className="text-gray-600 font-semibold">{balance} CSPR</span>
          )}
          <span className="font-mono">{truncatedAddress}</span>
        </button>

        {isOpen && (
          <div className="absolute right-0 mt-2 w-52 rounded-xl border border-gray-200 bg-white shadow-lg z-50">
            <div className="p-1.5">
              <button
                onClick={handleCopyAddress}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm text-foreground hover:bg-cyan-50 transition-colors"
              >
                <span className="text-base">📋</span>
                {copied ? "Copied!" : "Copy Address"}
              </button>

              {network === "localnet" && (
                <button
                  onClick={handleFaucetDrip}
                  disabled={isDripping}
                  className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm text-foreground hover:bg-cyan-50 transition-colors disabled:opacity-50"
                >
                  <span className="text-base">{isDripping ? "⏳" : "💧"}</span>
                  {isDripping ? "Dripping..." : "Faucet"}
                </button>
              )}

              <div className="my-1.5 border-t border-gray-100" />

              <button
                onClick={() => {
                  disconnect();
                  setIsOpen(false);
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm text-red-600 hover:bg-red-50 transition-colors"
              >
                <span className="text-base">⎋</span>
                Disconnect
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  if (availableWallets.length > 1 && showWalletSelect) {
    return (
      <div className="relative" ref={dropdownRef}>
        <button
          className="neon-button px-6 py-2.5 rounded-lg font-display text-sm tracking-wide opacity-50 cursor-not-allowed"
          disabled
        >
          SELECT WALLET
        </button>

        <div className="absolute right-0 mt-2 w-72 rounded-xl border border-gray-200 bg-white p-1.5 shadow-lg z-50">
          {availableWallets.map((wallet) => (
            <button
              key={wallet}
              onClick={() => handleConnect(wallet)}
              className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm text-foreground hover:bg-cyan-50 transition-colors"
            >
              <span className="text-cyan-600">🔗</span>
              {wallet ? walletDisplayNames[wallet] : "Unknown"}
            </button>
          ))}
          <div className="my-1.5 border-t border-gray-100" />
          <button
            onClick={() => setShowWalletSelect(false)}
            className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-sm text-muted-foreground hover:bg-gray-50 transition-colors"
          >
            Cancel
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        onClick={() => {
          if (availableWallets.length > 1) {
            setShowWalletSelect(true);
          } else {
            handleConnect();
          }
        }}
        disabled={isConnecting}
        className="neon-button px-6 py-2.5 rounded-lg font-display text-sm tracking-wide disabled:opacity-50"
      >
        {isConnecting ? "CONNECTING..." : "CONNECT"}
      </button>

      {error && (
        <div className="absolute right-0 mt-2 w-72 rounded-xl border border-red-200 bg-red-50 p-3 shadow-lg z-50">
          <p className="text-sm text-red-600">{error}</p>
        </div>
      )}
    </div>
  );
}
