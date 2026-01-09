"use client";

import { ReactNode } from "react";
import { WalletProvider } from "./wallet-provider";
import { LayoutWrapper } from "@/components/layout-wrapper";
import { Toaster } from "@/components/ui/sonner";

interface ProvidersProps {
  children: ReactNode;
}

export function Providers({ children }: ProvidersProps) {
  return (
    <WalletProvider>
      <LayoutWrapper>{children}</LayoutWrapper>
      <Toaster position="bottom-right" closeButton />
    </WalletProvider>
  );
}
