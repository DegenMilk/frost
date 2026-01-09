"use client";

import { useState, useRef, useEffect } from "react";
import { useWallet } from "@/providers/wallet-provider";
import type { CasperNetwork } from "@/providers/wallet-provider";

const networkConfig: Record<CasperNetwork, { label: string; color: string; disabled?: boolean }> = {
  localnet: { label: "Localnet", color: "text-yellow-400" },
  testnet: { label: "Testnet", color: "text-blue-400", disabled: true },
  mainnet: { label: "Mainnet", color: "text-green-400", disabled: true },
};

export function NetworkSelector() {
  const { network, setNetwork } = useWallet();
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const currentNetwork = networkConfig[network];

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleNetworkChange = (newNetwork: CasperNetwork) => {
    setNetwork(newNetwork);
    setIsOpen(false);
  };

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="neon-button px-4 py-2.5 rounded-lg font-display text-sm tracking-wide flex items-center gap-2"
      >
        <span className={`h-2 w-2 rounded-full ${currentNetwork.color} bg-current`} />
        <span className="hidden sm:inline">{currentNetwork.label.toUpperCase()}</span>
        <span className="text-xs">▾</span>
      </button>

      {isOpen && (
        <div className="absolute right-0 mt-2 w-48 rounded-xl border border-gray-200 bg-white shadow-lg z-50">
          <div className="p-1.5">
            {(Object.keys(networkConfig) as CasperNetwork[]).map((net) => {
              const config = networkConfig[net];
              const isSelected = net === network;
              const isDisabled = config.disabled;

              return (
                <button
                  key={net}
                  onClick={() => !isDisabled && handleNetworkChange(net)}
                  disabled={isDisabled}
                  className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-display tracking-wide transition-colors ${
                    isSelected
                      ? "text-cyan-600 bg-cyan-50"
                      : isDisabled
                      ? "opacity-50 cursor-not-allowed text-foreground"
                      : "text-foreground hover:bg-cyan-50"
                  }`}
                >
                  <span className={`h-2 w-2 rounded-full ${isDisabled ? "bg-gray-400" : config.color.replace("text-", "bg-")}`} />
                  {config.label.toUpperCase()}
                  {isSelected && (
                    <span className="ml-auto text-xs text-gray-500">Active</span>
                  )}
                  {isDisabled && !isSelected && (
                    <span className="ml-auto text-xs text-gray-500">Soon</span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
