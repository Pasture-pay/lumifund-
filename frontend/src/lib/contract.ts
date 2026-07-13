/**
 * Soroban RPC client bindings for LumiFund contracts.
 *
 * Uses @stellar/stellar-sdk's ContractClient utilities to build,
 * simulate, and submit transactions to the Soroban RPC node.
 */

import {
  Contract,
  Networks,
  SorobanRpc,
  Transaction,
  TransactionBuilder,
  BASE_FEE,
  xdr,
  Address,
  nativeToScVal,
  scValToNative,
} from "@stellar/stellar-sdk";

// ── Config ────────────────────────────────────────────────────────────────────

export const NETWORK_PASSPHRASE =
  process.env.NEXT_PUBLIC_STELLAR_NETWORK === "mainnet"
    ? Networks.PUBLIC
    : Networks.TESTNET;

export const RPC_URL =
  process.env.NEXT_PUBLIC_SOROBAN_RPC_URL ??
  "https://soroban-testnet.stellar.org";

export const LIVESTOCK_NFT_CONTRACT_ID =
  process.env.NEXT_PUBLIC_LIVESTOCK_NFT_CONTRACT_ID ?? "";

export const LENDING_POOL_CONTRACT_ID =
  process.env.NEXT_PUBLIC_LENDING_POOL_CONTRACT_ID ?? "";

export const USDC_CONTRACT_ID =
  process.env.NEXT_PUBLIC_USDC_CONTRACT_ID ?? "";

// 7 decimals — Stellar USDC standard
export const USDC_SCALAR = 10_000_000n;

// ── Shared RPC Server ─────────────────────────────────────────────────────────

function getRpcServer(): SorobanRpc.Server {
  return new SorobanRpc.Server(RPC_URL, { allowHttp: false });
}

// ── Types ─────────────────────────────────────────────────────────────────────

export type HealthStatus = "Healthy" | "UnderObservation" | "Quarantined";

export interface AnimalMetadata {
  breed: string;
  weightKg: number;
  appraisedValueUsdc: bigint;
  rfidTag: string;
  healthStatus: HealthStatus;
  mintedAt: bigint;
}

export interface LoanInfo {
  farmer: string;
  principal: bigint;
  openedAt: bigint;
  dueInSeconds: bigint;
}

export interface PoolStats {
  tvl: bigint;
  sharePrice: bigint;
}

// ── Helper: build base transaction ───────────────────────────────────────────

async function buildBaseTx(
  caller: string,
  server: SorobanRpc.Server
): Promise<TransactionBuilder> {
  const account = await server.getAccount(caller);
  return new TransactionBuilder(account, {
    fee: BASE_FEE,
    networkPassphrase: NETWORK_PASSPHRASE,
  });
}

// ── Helper: simulate → assemble → sign → submit ───────────────────────────────

export async function simulateAndSend(
  txXdr: string,
  signFn: (xdr: string) => Promise<string>
): Promise<string> {
  const server = getRpcServer();
  const tx = TransactionBuilder.fromXDR(txXdr, NETWORK_PASSPHRASE) as Transaction;

  const simResult = await server.simulateTransaction(tx);
  if (SorobanRpc.Api.isSimulationError(simResult)) {
    throw new Error(`Simulation failed: ${simResult.error}`);
  }

  const assembled = SorobanRpc.assembleTransaction(tx, simResult).build();
  const signedXdr = await signFn(assembled.toXDR());

  const signedTx = TransactionBuilder.fromXDR(
    signedXdr,
    NETWORK_PASSPHRASE
  ) as Transaction;

  const result = await server.sendTransaction(signedTx);
  if (result.status === "ERROR") {
    throw new Error(`Transaction failed: ${JSON.stringify(result.errorResult)}`);
  }

  // Poll for confirmation
  let response = await server.getTransaction(result.hash);
  while (
    response.status === SorobanRpc.Api.GetTransactionStatus.NOT_FOUND
  ) {
    await new Promise((r) => setTimeout(r, 1500));
    response = await server.getTransaction(result.hash);
  }

  if (response.status === SorobanRpc.Api.GetTransactionStatus.FAILED) {
    throw new Error("Transaction failed on-chain");
  }

  return result.hash;
}

// ── Livestock NFT Contract ────────────────────────────────────────────────────

export const livestockNftContract = {
  /**
   * Fetch all token IDs owned by a Stellar address.
   */
  async tokensOf(ownerPublicKey: string): Promise<bigint[]> {
    const server = getRpcServer();
    const contract = new Contract(LIVESTOCK_NFT_CONTRACT_ID);
    const ownerAddress = Address.fromString(ownerPublicKey);

    const builder = await buildBaseTx(ownerPublicKey, server);
    const tx = builder
      .addOperation(
        contract.call("tokens_of", nativeToScVal(ownerAddress, { type: "address" }))
      )
      .setTimeout(30)
      .build();

    const sim = await server.simulateTransaction(tx);
    if (SorobanRpc.Api.isSimulationError(sim)) {
      throw new Error(`tokens_of simulation failed: ${sim.error}`);
    }

    const result = (sim as SorobanRpc.Api.SimulateTransactionSuccessResponse)
      .result?.retval;
    if (!result) return [];

    const arr = scValToNative(result) as unknown[];
    return arr.map((v) => BigInt(String(v)));
  },

  /**
   * Fetch metadata for a given token ID.
   */
  async getMetadata(
    callerPublicKey: string,
    tokenId: bigint
  ): Promise<AnimalMetadata> {
    const server = getRpcServer();
    const contract = new Contract(LIVESTOCK_NFT_CONTRACT_ID);

    const builder = await buildBaseTx(callerPublicKey, server);
    const tx = builder
      .addOperation(
        contract.call(
          "get_metadata",
          xdr.ScVal.scvU64(xdr.Uint64.fromString(tokenId.toString()))
        )
      )
      .setTimeout(30)
      .build();

    const sim = await server.simulateTransaction(tx);
    if (SorobanRpc.Api.isSimulationError(sim)) {
      throw new Error(`get_metadata simulation failed: ${sim.error}`);
    }

    const retval = (sim as SorobanRpc.Api.SimulateTransactionSuccessResponse)
      .result?.retval;
    if (!retval) throw new Error("No metadata returned");

    const raw = scValToNative(retval) as Record<string, unknown>;

    return {
      breed: String(raw["breed"]),
      weightKg: Number(raw["weight_kg"]),
      appraisedValueUsdc: BigInt(String(raw["appraised_value_usdc"])),
      rfidTag: String(raw["rfid_tag"]),
      healthStatus: String(raw["health_status"]) as HealthStatus,
      mintedAt: BigInt(String(raw["minted_at"])),
    };
  },
};

// ── Lending Pool Contract ─────────────────────────────────────────────────────

export const lendingPoolContract = {
  /**
   * Fetch the current pool stats (TVL and share price).
   */
  async getPoolStats(callerPublicKey: string): Promise<PoolStats> {
    const server = getRpcServer();
    const contract = new Contract(LENDING_POOL_CONTRACT_ID);

    const builder = await buildBaseTx(callerPublicKey, server);

    // TVL
    const tvlTx = builder
      .addOperation(contract.call("tvl"))
      .setTimeout(30)
      .build();

    const tvlSim = await server.simulateTransaction(tvlTx);
    if (SorobanRpc.Api.isSimulationError(tvlSim)) {
      throw new Error(`tvl simulation failed: ${tvlSim.error}`);
    }
    const tvlRetval = (
      tvlSim as SorobanRpc.Api.SimulateTransactionSuccessResponse
    ).result?.retval;
    const tvl = tvlRetval ? BigInt(String(scValToNative(tvlRetval))) : 0n;

    // Share price
    const builder2 = await buildBaseTx(callerPublicKey, server);
    const spTx = builder2
      .addOperation(contract.call("share_price"))
      .setTimeout(30)
      .build();
    const spSim = await server.simulateTransaction(spTx);
    if (SorobanRpc.Api.isSimulationError(spSim)) {
      throw new Error(`share_price simulation failed: ${spSim.error}`);
    }
    const spRetval = (
      spSim as SorobanRpc.Api.SimulateTransactionSuccessResponse
    ).result?.retval;
    const sharePrice = spRetval
      ? BigInt(String(scValToNative(spRetval)))
      : 10_000_000n;

    return { tvl, sharePrice };
  },

  /**
   * Build a deposit transaction XDR (caller must sign and submit).
   */
  async buildDepositTx(
    investorPublicKey: string,
    amountUsdc: bigint
  ): Promise<string> {
    const server = getRpcServer();
    const contract = new Contract(LENDING_POOL_CONTRACT_ID);
    const investorAddress = Address.fromString(investorPublicKey);

    const builder = await buildBaseTx(investorPublicKey, server);
    const tx = builder
      .addOperation(
        contract.call(
          "deposit",
          nativeToScVal(investorAddress, { type: "address" }),
          xdr.ScVal.scvI128(
            new xdr.Int128Parts({
              hi: xdr.Int64.fromString("0"),
              lo: xdr.Uint64.fromString(amountUsdc.toString()),
            })
          )
        )
      )
      .setTimeout(30)
      .build();

    return tx.toXDR();
  },

  /**
   * Build a borrow transaction XDR.
   */
  async buildBorrowTx(
    farmerPublicKey: string,
    tokenId: bigint,
    amountUsdc: bigint
  ): Promise<string> {
    const server = getRpcServer();
    const contract = new Contract(LENDING_POOL_CONTRACT_ID);
    const farmerAddress = Address.fromString(farmerPublicKey);

    const builder = await buildBaseTx(farmerPublicKey, server);
    const tx = builder
      .addOperation(
        contract.call(
          "borrow",
          nativeToScVal(farmerAddress, { type: "address" }),
          xdr.ScVal.scvU64(xdr.Uint64.fromString(tokenId.toString())),
          xdr.ScVal.scvI128(
            new xdr.Int128Parts({
              hi: xdr.Int64.fromString("0"),
              lo: xdr.Uint64.fromString(amountUsdc.toString()),
            })
          )
        )
      )
      .setTimeout(30)
      .build();

    return tx.toXDR();
  },

  /**
   * Build a repay transaction XDR.
   */
  async buildRepayTx(
    farmerPublicKey: string,
    tokenId: bigint
  ): Promise<string> {
    const server = getRpcServer();
    const contract = new Contract(LENDING_POOL_CONTRACT_ID);
    const farmerAddress = Address.fromString(farmerPublicKey);

    const builder = await buildBaseTx(farmerPublicKey, server);
    const tx = builder
      .addOperation(
        contract.call(
          "repay",
          nativeToScVal(farmerAddress, { type: "address" }),
          xdr.ScVal.scvU64(xdr.Uint64.fromString(tokenId.toString()))
        )
      )
      .setTimeout(30)
      .build();

    return tx.toXDR();
  },

  /**
   * Fetch investor shares.
   */
  async sharesOf(
    callerPublicKey: string,
    investorPublicKey: string
  ): Promise<bigint> {
    const server = getRpcServer();
    const contract = new Contract(LENDING_POOL_CONTRACT_ID);
    const investorAddress = Address.fromString(investorPublicKey);

    const builder = await buildBaseTx(callerPublicKey, server);
    const tx = builder
      .addOperation(
        contract.call(
          "shares_of",
          nativeToScVal(investorAddress, { type: "address" })
        )
      )
      .setTimeout(30)
      .build();

    const sim = await server.simulateTransaction(tx);
    if (SorobanRpc.Api.isSimulationError(sim)) return 0n;

    const retval = (sim as SorobanRpc.Api.SimulateTransactionSuccessResponse)
      .result?.retval;
    return retval ? BigInt(String(scValToNative(retval))) : 0n;
  },
};

// ── Utility: format USDC ──────────────────────────────────────────────────────

export function formatUsdc(stroops: bigint, decimals = 2): string {
  const whole = stroops / USDC_SCALAR;
  const frac = stroops % USDC_SCALAR;
  const fracStr = frac.toString().padStart(7, "0").slice(0, decimals);
  return `${whole.toLocaleString()}.${fracStr}`;
}

export function parseUsdc(value: string): bigint {
  const [whole, frac = ""] = value.split(".");
  const fracPadded = frac.slice(0, 7).padEnd(7, "0");
  return BigInt(whole) * USDC_SCALAR + BigInt(fracPadded);
}
