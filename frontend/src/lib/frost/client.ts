/**
 * Frost Client SDK
 *
 * Provides typed methods for interacting with Frost contracts.
 * Uses casper-js-sdk for Casper Network communication.
 */

import {
  CasperClient,
  CLPublicKey,
  CLValueBuilder,
  DeployUtil,
  RuntimeArgs,
} from 'casper-js-sdk';
import {
  getNetworkConfig,
  ENTRY_POINTS,
  GAS_LIMITS,
  type NetworkConfig,
} from './config';
import { csprToMotes } from './types';

export class FrostClient {
  private client: CasperClient;
  private config: NetworkConfig;

  constructor(config?: NetworkConfig) {
    this.config = config || getNetworkConfig();
    this.client = new CasperClient(this.config.nodeUrl);
  }

  // ============ HELPER METHODS ============

  private getContractHash(contract: 'nft' | 'marketplace' | 'auction'): string {
    switch (contract) {
      case 'nft':
        return this.config.contracts.frostNft;
      case 'marketplace':
        return this.config.contracts.frostMarketplace;
      case 'auction':
        return this.config.contracts.frostAuction;
    }
  }

  /**
   * Create a deploy for calling a contract
   */
  async createDeploy(
    contract: 'nft' | 'marketplace' | 'auction',
    entryPoint: string,
    args: RuntimeArgs,
    senderPublicKey: CLPublicKey,
    paymentAmount: string,
    transferAmount?: string
  ): Promise<DeployUtil.Deploy> {
    const contractHash = this.getContractHash(contract);
    const contractHashBytes = Uint8Array.from(
      Buffer.from(contractHash.replace('hash-', ''), 'hex')
    );

    const deployParams = new DeployUtil.DeployParams(
      senderPublicKey,
      this.config.chainName
    );

    let session: DeployUtil.ExecutableDeployItem;

    if (transferAmount) {
      // For payable calls, include the CSPR amount
      const transferArgs = RuntimeArgs.fromMap({
        ...Object.fromEntries(
          Array.from(args.args.entries()).map(([k, v]) => [k, v])
        ),
        amount: CLValueBuilder.u512(transferAmount),
      });

      session = DeployUtil.ExecutableDeployItem.newStoredContractByHash(
        contractHashBytes,
        entryPoint,
        transferArgs
      );
    } else {
      session = DeployUtil.ExecutableDeployItem.newStoredContractByHash(
        contractHashBytes,
        entryPoint,
        args
      );
    }

    const payment = DeployUtil.standardPayment(paymentAmount);

    return DeployUtil.makeDeploy(deployParams, session, payment);
  }

  /**
   * Sign and send a deploy
   */
  async signAndSendDeploy(
    deploy: DeployUtil.Deploy,
    signatureCallback: (deploy: DeployUtil.Deploy) => Promise<DeployUtil.Deploy>
  ): Promise<string> {
    const signedDeploy = await signatureCallback(deploy);
    const result = await this.client.putDeploy(signedDeploy);
    return result;
  }

  // ============ NFT METHODS ============

  /**
   * Create deploy to mint an NFT
   * @param to - Recipient address
   * @param metadataUri - IPFS URI for metadata
   * @param initialStakeCspr - Optional initial stake in CSPR
   * @param senderPublicKey - Sender's public key
   */
  async createMintDeploy(
    to: CLPublicKey,
    metadataUri: string,
    senderPublicKey: CLPublicKey,
    initialStakeCspr?: number
  ): Promise<DeployUtil.Deploy> {
    const args = RuntimeArgs.fromMap({
      to: CLValueBuilder.key(to),
      metadata_uri: CLValueBuilder.string(metadataUri),
    });

    return this.createDeploy(
      'nft',
      ENTRY_POINTS.NFT_MINT,
      args,
      senderPublicKey,
      GAS_LIMITS.MINT,
      initialStakeCspr ? csprToMotes(initialStakeCspr) : undefined
    );
  }

  /**
   * Create deploy to stake CSPR to an NFT vault
   */
  async createStakeToVaultDeploy(
    tokenId: number,
    amountCspr: number,
    senderPublicKey: CLPublicKey
  ): Promise<DeployUtil.Deploy> {
    const args = RuntimeArgs.fromMap({
      token_id: CLValueBuilder.u64(tokenId),
    });

    return this.createDeploy(
      'nft',
      ENTRY_POINTS.NFT_STAKE_TO_VAULT,
      args,
      senderPublicKey,
      GAS_LIMITS.STAKE,
      csprToMotes(amountCspr)
    );
  }

  /**
   * Create deploy to unstake CSPR from an NFT vault
   */
  async createUnstakeFromVaultDeploy(
    tokenId: number,
    amountCspr: number,
    senderPublicKey: CLPublicKey
  ): Promise<DeployUtil.Deploy> {
    const args = RuntimeArgs.fromMap({
      token_id: CLValueBuilder.u64(tokenId),
      amount: CLValueBuilder.u512(csprToMotes(amountCspr)),
    });

    return this.createDeploy(
      'nft',
      ENTRY_POINTS.NFT_UNSTAKE_FROM_VAULT,
      args,
      senderPublicKey,
      GAS_LIMITS.UNSTAKE
    );
  }

  // ============ MARKETPLACE METHODS ============

  /**
   * Create deploy to list an NFT for sale
   */
  async createListDeploy(
    tokenId: number,
    priceCspr: number,
    senderPublicKey: CLPublicKey
  ): Promise<DeployUtil.Deploy> {
    const args = RuntimeArgs.fromMap({
      token_id: CLValueBuilder.u64(tokenId),
      price: CLValueBuilder.u512(csprToMotes(priceCspr)),
    });

    return this.createDeploy(
      'marketplace',
      ENTRY_POINTS.MARKETPLACE_LIST,
      args,
      senderPublicKey,
      GAS_LIMITS.LIST
    );
  }

  /**
   * Create deploy to cancel a listing
   */
  async createCancelListingDeploy(
    listingId: number,
    senderPublicKey: CLPublicKey
  ): Promise<DeployUtil.Deploy> {
    const args = RuntimeArgs.fromMap({
      listing_id: CLValueBuilder.u64(listingId),
    });

    return this.createDeploy(
      'marketplace',
      ENTRY_POINTS.MARKETPLACE_CANCEL_LISTING,
      args,
      senderPublicKey,
      GAS_LIMITS.VIEW_CALL
    );
  }

  /**
   * Create deploy to buy a listed NFT
   */
  async createBuyDeploy(
    listingId: number,
    priceCspr: number,
    senderPublicKey: CLPublicKey
  ): Promise<DeployUtil.Deploy> {
    const args = RuntimeArgs.fromMap({
      listing_id: CLValueBuilder.u64(listingId),
    });

    return this.createDeploy(
      'marketplace',
      ENTRY_POINTS.MARKETPLACE_BUY,
      args,
      senderPublicKey,
      GAS_LIMITS.BUY,
      csprToMotes(priceCspr)
    );
  }

  // ============ AUCTION METHODS ============

  /**
   * Create deploy to create an auction
   * Note: Pass 0 or omit durationMs to use the contract's default (7 days)
   */
  async createAuctionDeploy(
    tokenId: number,
    startingPriceCspr: number,
    reservePriceCspr: number,
    durationMs: number,
    senderPublicKey: CLPublicKey
  ): Promise<DeployUtil.Deploy> {
    // Use default 7-day duration if not specified
    const duration = durationMs > 0 ? durationMs : 7 * 24 * 60 * 60 * 1000;

    const args = RuntimeArgs.fromMap({
      token_id: CLValueBuilder.u64(tokenId),
      starting_price: CLValueBuilder.u512(csprToMotes(startingPriceCspr)),
      reserve_price: CLValueBuilder.u512(csprToMotes(reservePriceCspr)),
      duration_ms: CLValueBuilder.u64(duration),
    });

    return this.createDeploy(
      'auction',
      ENTRY_POINTS.AUCTION_CREATE,
      args,
      senderPublicKey,
      GAS_LIMITS.CREATE_AUCTION
    );
  }

  /**
   * Create deploy to place a bid on an auction
   */
  async createPlaceBidDeploy(
    auctionId: number,
    bidAmountCspr: number,
    senderPublicKey: CLPublicKey
  ): Promise<DeployUtil.Deploy> {
    const args = RuntimeArgs.fromMap({
      auction_id: CLValueBuilder.u64(auctionId),
    });

    return this.createDeploy(
      'auction',
      ENTRY_POINTS.AUCTION_PLACE_BID,
      args,
      senderPublicKey,
      GAS_LIMITS.PLACE_BID,
      csprToMotes(bidAmountCspr)
    );
  }

  /**
   * Create deploy to settle an auction
   */
  async createSettleAuctionDeploy(
    auctionId: number,
    senderPublicKey: CLPublicKey
  ): Promise<DeployUtil.Deploy> {
    const args = RuntimeArgs.fromMap({
      auction_id: CLValueBuilder.u64(auctionId),
    });

    return this.createDeploy(
      'auction',
      ENTRY_POINTS.AUCTION_SETTLE,
      args,
      senderPublicKey,
      GAS_LIMITS.SETTLE_AUCTION
    );
  }

  /**
   * Create deploy to claim a losing bid
   */
  async createClaimBidDeploy(
    auctionId: number,
    senderPublicKey: CLPublicKey
  ): Promise<DeployUtil.Deploy> {
    const args = RuntimeArgs.fromMap({
      auction_id: CLValueBuilder.u64(auctionId),
    });

    return this.createDeploy(
      'auction',
      ENTRY_POINTS.AUCTION_CLAIM_BID,
      args,
      senderPublicKey,
      GAS_LIMITS.VIEW_CALL
    );
  }

  // ============ VIEW METHODS (RPC) ============

  /**
   * Get the node RPC client for direct queries
   */
  getNodeClient() {
    return this.client.nodeClient;
  }

  /**
   * Get deploy status
   */
  async getDeployInfo(deployHash: string) {
    return this.client.getDeploy(deployHash);
  }

  /**
   * Wait for deploy to be processed
   */
  async waitForDeploy(deployHash: string, timeoutMs = 60000): Promise<boolean> {
    const startTime = Date.now();

    while (Date.now() - startTime < timeoutMs) {
      try {
        const result = await this.client.getDeploy(deployHash);
        // casper-js-sdk v2 returns an array [deploy, executionResult]
        if (result && result.length >= 2) {
          const executionInfo = result[1];
          // Check if execution completed successfully
          if (executionInfo && typeof executionInfo === 'object') {
            // Handle different possible result structures
            const execResult = (executionInfo as { result?: unknown }).result;
            if (execResult && typeof execResult === 'object') {
              return 'Success' in (execResult as object);
            }
          }
        }
      } catch {
        // Deploy not yet available
      }

      await new Promise((resolve) => setTimeout(resolve, 2000));
    }

    throw new Error('Deploy timeout');
  }
}

/** Singleton instance */
let clientInstance: FrostClient | null = null;

/** Get or create the Frost client instance */
export function getFrostClient(): FrostClient {
  if (!clientInstance) {
    clientInstance = new FrostClient();
  }
  return clientInstance;
}
