# Frost

## One Liner

A yield-bearing NFT marketplace where every NFT has an attached staking vault and all auction bids earn rewards - making idle marketplace capital productive.

## Key Innovation Domains

- **NFT Marketplace**
- **Yield-Bearing NFTs**
- **Stake-to-Bid Auctions**
- **Native Staking Integration**
- **Zero-Gas Events (CEP-88)**

## Detailed Build Description

Frost is a novel NFT marketplace built for Casper Network 2.0 that introduces **yield-bearing NFTs** and **stake-to-bid auctions** - making idle marketplace capital productive through native staking integration.

### The Problem

Traditional NFT marketplaces have significant capital inefficiency:

1. **Idle NFT Liquidity** - CSPR sitting in marketplace contracts earns nothing
2. **Locked Bid Capital** - Bidders lock funds in auctions with zero return
3. **Wasted Opportunity** - Losing bidders get nothing for their time and capital
4. **No Intrinsic Value** - NFTs have no guaranteed floor beyond speculation

### Our Solution

Frost solves all four problems by leveraging Casper 2.0's "Contract Access to Auction":

1. **Yield-Bearing NFTs** - Every NFT has an attached staking vault
2. **Stake-to-Bid** - All auction bids are staked and earn rewards
3. **Loser Rewards** - Losing bidders get their bid back + staking rewards
4. **Intrinsic Floor** - NFT floor = art value + staked CSPR

### How It Works

#### Yield-Bearing NFTs

```
┌─────────────────────────────────────────┐
│            YIELD-BEARING NFT            │
│  ┌─────────────┐    ┌────────────────┐  │
│  │   Artwork   │    │  Staking Vault │  │
│  │   Metadata  │ +  │  100 CSPR      │  │
│  │             │    │  +12 rewards   │  │
│  └─────────────┘    └────────────────┘  │
│                                         │
│  Value = Art + Vault = Growing Floor!   │
└─────────────────────────────────────────┘
```

- Mint NFTs with optional initial CSPR stake
- Add more CSPR to vault anytime
- Vault earns ~9% APY staking rewards
- When NFT sells, buyer gets artwork + entire staking vault
- Older NFTs become more valuable (accumulated rewards)

#### Stake-to-Bid Auctions

```
Traditional Auction:          Frost Auction:
┌──────────────────┐         ┌──────────────────┐
│ Bid 100 CSPR     │         │ Bid 100 CSPR     │
│ ❌ Locked, idle  │         │ ✅ Staked, earning│
│                  │         │                  │
│ Lose = get 100   │         │ Lose = get 102   │
│         back     │         │   (bid + rewards)│
└──────────────────┘         └──────────────────┘
```

- All bids automatically staked via System Auction
- Bidders earn staking rewards while auction runs
- Winner's stake goes to seller
- **Losers get bid back + earned rewards**
- Longer auctions = more rewards for everyone

### Technical Architecture

```
┌─────────────────────────────────────────────────────────────────────┐
│                        FROST MARKETPLACE                             │
│                                                                      │
│  ┌────────────────┐   ┌────────────────┐   ┌────────────────┐       │
│  │   FROST NFT    │   │   MARKETPLACE  │   │    AUCTION     │       │
│  │   (CEP-78)     │   │                │   │  (Stake-to-Bid)│       │
│  │                │   │  • list()      │   │                │       │
│  │  + Staking     │   │  • buy()       │   │  • bid()       │       │
│  │    Vaults      │   │  • royalties   │   │  • claim()     │       │
│  └───────┬────────┘   └───────┬────────┘   └───────┬────────┘       │
│          │                    │                    │                 │
│          └────────────────────┼────────────────────┘                 │
│                               │                                      │
│                               ▼                                      │
│                    ┌────────────────────┐                            │
│                    │   SYSTEM AUCTION   │                            │
│                    │   (Native Staking) │                            │
│                    └────────────────────┘                            │
└─────────────────────────────────────────────────────────────────────┘
```

### Smart Contracts

| Contract | Description |
|----------|-------------|
| **FrostNft** | CEP-78 NFT with attached staking vaults |
| **FrostMarketplace** | Listings, sales, royalty distribution |
| **FrostAuction** | Stake-to-bid auction system |

### Key Features

| Feature | Description |
|---------|-------------|
| **Yield-Bearing NFTs** | Every NFT has a staking vault earning ~9% APY |
| **Stake-to-Bid** | Auction bids are staked, earning rewards |
| **Loser Rewards** | Losing bidders get bid + rewards back |
| **Growing Floor** | NFT value increases as vault compounds |
| **Zero-Gas Events** | CEP-88 native events for real-time UI |
| **14h Unbonding** | Casper-native withdrawal timing |

### Yield Economics

```
NFT with 100 CSPR vault:
├── Day 0: Vault = 100 CSPR
├── Day 30: Vault = 100.74 CSPR (+0.74%)
├── Day 90: Vault = 102.21 CSPR (+2.21%)
└── Day 365: Vault = 109.00 CSPR (+9% APY)

Auction bid of 500 CSPR for 7 days:
├── Staked during auction: 7 days
├── Estimated rewards: ~0.85 CSPR
├── If lose: Get 500.85 CSPR back
└── Zero opportunity cost for bidding!
```

### What Makes Frost Unique

| Feature | OpenSea | Blur | **Frost** |
|---------|---------|------|-----------|
| Bid funds earn yield | ❌ | ❌ | ✅ |
| NFTs have staking vaults | ❌ | ❌ | ✅ |
| Losing bidders profit | ❌ | ❌ | ✅ |
| Zero-gas events | ❌ | ❌ | ✅ |
| Growing floor price | ❌ | ❌ | ✅ |

### Why Frost?

The name "Frost" represents:
1. **Frozen assets earning** - Idle capital is "frozen" into productive staking
2. **Cool economics** - Even losing bidders stay cool (they earn rewards)
3. **Companion to Thaw** - Same Casper 2.0 staking innovation

## Team

### Gabriel
Full-stack blockchain developer with expertise in smart contract development and DeFi protocols. Passionate about building innovative financial infrastructure on next-generation blockchain networks.

### [Team Member 2]
[Add second team member description here]

## Technology Stack Used

- [x] Odra Framework
- [ ] Native Casper Rust SDK
- [ ] CSPR.click
- [ ] CSPR.cloud
- [x] JavaScript/TypeScript SDK
- [ ] Python SDK
- [ ] Other

## Demo Flow

1. **Connect Wallet** - Show CSPR balance
2. **Mint Yield-Bearing NFT** - Mint with 50 CSPR initial stake
3. **View Vault** - Show staked amount and estimated APY
4. **List for Sale** - List NFT at 200 CSPR
5. **Create Auction** - Create stake-to-bid auction
6. **Place Bids** - Show bids being staked
7. **Settle Auction** - Winner gets NFT + vault
8. **Claim Losing Bid** - Show bid + rewards returned
9. **Compound Vault** - Demonstrate rewards accumulation

## Contract Addresses (Localnet)

Deployed and tested on NCTL localnet. Ready for testnet deployment.

| Contract | Address |
|----------|---------|
| FrostNft | `hash-...` |
| FrostMarketplace | `hash-...` |
| FrostAuction | `hash-...` |
