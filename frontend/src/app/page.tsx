import Image from "next/image";
import Link from "next/link";
import { ConnectButton } from "@/components/connect-button";

export default function Home() {
  return (
    <main className="min-h-screen flex flex-col items-center justify-center p-8 neon-grid">
      <div className="text-center space-y-8">
        <Image
          src="/frost-text.png"
          alt="Frost"
          width={300}
          height={80}
          priority
          className="h-auto mx-auto"
        />
        <p className="text-xl md:text-2xl text-muted-foreground max-w-2xl">
          Yield-Bearing NFT Marketplace on Casper Network
        </p>
        <div className="flex gap-4 justify-center">
          <Link
            href="/explore"
            className="neon-button-solid px-8 py-3 rounded-lg font-display text-sm tracking-wide"
          >
            LAUNCH APP
          </Link>
          <ConnectButton />
        </div>
      </div>
    </main>
  );
}
