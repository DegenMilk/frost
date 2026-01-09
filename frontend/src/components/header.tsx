"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { ConnectButton } from "./connect-button";
import { NetworkSelector } from "./network-selector";

const navLinks = [
  { href: "/explore", label: "Explore" },
  { href: "/auctions", label: "Auctions" },
  { href: "/create", label: "Create" },
  { href: "/profile", label: "Profile" },
];

export function Header() {
  const pathname = usePathname();

  return (
    <header className="fixed top-0 left-0 right-0 z-50 bg-white border-b border-gray-200 shadow-sm">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Logo */}
          <Link href="/" className="flex items-center gap-2">
            <Image
              src="/frost-text.png"
              alt="Frost"
              width={160}
              height={44}
              className="h-11 w-auto"
            />
          </Link>

          {/* Navigation */}
          <nav className="hidden md:flex items-center gap-1">
            {navLinks.map((link) => {
              const isActive = pathname === link.href;
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className={`px-4 py-2 rounded-lg font-display text-sm tracking-wide transition-all ${
                    isActive
                      ? "neon-text bg-cyan-500/10"
                      : "text-muted-foreground hover:text-foreground hover:bg-cyan-500/5"
                  }`}
                >
                  {link.label.toUpperCase()}
                </Link>
              );
            })}
          </nav>

          {/* Network & Connect Button */}
          <div className="flex items-center gap-2">
            <NetworkSelector />
            <ConnectButton />
          </div>
        </div>
      </div>

      {/* Mobile Navigation */}
      <nav className="md:hidden border-t border-cyan-500/10 px-4 py-2 flex justify-around">
        {navLinks.map((link) => {
          const isActive = pathname === link.href;
          return (
            <Link
              key={link.href}
              href={link.href}
              className={`px-3 py-1.5 rounded-lg font-display text-xs tracking-wide transition-all ${
                isActive
                  ? "neon-text bg-cyan-500/10"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {link.label.toUpperCase()}
            </Link>
          );
        })}
      </nav>
    </header>
  );
}
