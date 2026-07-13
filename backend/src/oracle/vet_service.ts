/**
 * vet_service.ts
 *
 * Simulates the veterinary/insurance verification layer.
 *
 * In production this module would:
 *   1. Submit animal data to a licensed vet API / insurer.
 *   2. Wait for a human underwriter to approve.
 *   3. Receive an appraised value and insurance policy ID.
 *
 * For this build it auto-approves and computes a deterministic
 * appraised value based on breed and weight.
 */

import {
  Keypair,
  Networks,
  TransactionBuilder,
  BASE_FEE,
  Contract,
  Address,
  xdr,
  nativeToScVal,
  SorobanRpc,
  Operation,
} from "@stellar/stellar-sdk";

// ── Types ─────────────────────────────────────────────────────────────────────

export interface VetApprovalInput {
  farmerPublicKey: string;
  breed: string;
  weightKg: number;
  rfidTag: string;
}

export interface VetApprovalResult {
  approved: boolean;
  appraisedValueUsdc: bigint;
  /** On-chain TX hash of the mint call */
  txHash: string;
  tokenId: bigint;
  reason?: string;
}

// ── Breed price coefficients (USD per kg) ─────────────────────────────────────
// Reflects approximate real-world market prices.

const BREED_PRICE_PER_KG_USD: Record<string, number> = {
  Angus: 3.5,
  Hereford: 3.2,
  Brahman: 2.8,
  Simmental: 3.0,
  Charolais: 3.3,
  Holstein: 2.5,
  Shorthorn: 2.9,
};
const DEFAULT_PRICE_PER_KG_USD = 2.5;

// Minimum and maximum appraisal guardrails
const MIN_APPRAISAL_USD = 200;
const MAX_APPRAISAL_USD = 5000;
const USDC_SCALAR = 10_000_000n;

// ── Helpers ───────────────────────────────────────────────────────────────────

function computeAppraisal(breed: string, weightKg: number): bigint {
  const pricePerKg =
    BREED_PRICE_PER_KG_USD[breed] ?? DEFAULT_PRICE_PER_KG_USD;
  let usdValue = Math.round(pricePerKg * weightKg);
  usdValue = Math.max(MIN_APPRAISAL_USD, Math.min(MAX_APPRAISAL_USD, usdValue));
  return BigInt(usdValue) * USDC_SCALAR;
}

function getOracleKeypair(): Keypair {
  const secret = process.env.ORACLE_SECRET_KEY;
  if (!secret) {
    // Deterministic test keypair — NEVER use in production
    console.warn(
      "⚠️  ORACLE_SECRET_KEY not set. Using a dev test keypair — DO NOT use in production."
    );
    return Keypair.fromSecret(
      "SCZANGBA5XYITUFKW3XUZOQ7AIDJQ7RCBUMRKM7FTIJ4IIVS7CTABZJZ"
    );
  }
  return Keypair.fromSecret(secret);
}

function getRpcServer(): SorobanRpc.Server {
  const url =
    process.env.SOROBAN_RPC_URL ?? "https://soroban-testnet.stellar.org";
  return new SorobanRpc.Server(url, { allowHttp: url.startsWith("http://") });
}

function getNetworkPassphrase(): string {
  return process.env.STELLAR_NETWORK === "mainnet"
    ? Networks.PUBLIC
    : Networks.TESTNET;
}

// ── Main verification + mint flow ─────────────────────────────────────────────

export async function verifyAndMint(
  input: VetApprovalInput
): Promise<VetApprovalResult> {
  const { farmerPublicKey, breed, weightKg, rfidTag } = input;

  // Step 1: Simulate vet approval
  if (weightKg < 50 || weightKg > 1500) {
    return {
      approved: false,
      appraisedValueUsdc: 0n,
      txHash: "",
      tokenId: 0n,
      reason: `Weight ${weightKg}kg is outside acceptable range (50–1500 kg).`,
    };
  }

  const appraisedValueUsdc = computeAppraisal(breed, weightKg);

  // Step 2: Build the mint transaction
  const oracleKeypair = getOracleKeypair();
  const server = getRpcServer();
  const networkPassphrase = getNetworkPassphrase();
  const contractId = process.env.LIVESTOCK_NFT_CONTRACT_ID ?? "";

  if (!contractId) {
    throw new Error(
      "LIVESTOCK_NFT_CONTRACT_ID env var is not set. Run deploy.sh first."
    );
  }

  const oracleAccount = await server.getAccount(oracleKeypair.publicKey());
  const farmerAddress = Address.fromString(farmerPublicKey);
  const contract = new Contract(contractId);

  // Build AnimalMetadata as a Soroban map
  const metadataScVal = xdr.ScVal.scvMap([
    new xdr.ScMapEntry({
      key: xdr.ScVal.scvSymbol("breed"),
      val: xdr.ScVal.scvString(breed),
    }),
    new xdr.ScMapEntry({
      key: xdr.ScVal.scvSymbol("health_status"),
      val: xdr.ScVal.scvVec([xdr.ScVal.scvSymbol("Healthy")]),
    }),
    new xdr.ScMapEntry({
      key: xdr.ScVal.scvSymbol("minted_at"),
      val: xdr.ScVal.scvU64(
        xdr.Uint64.fromString(Math.floor(Date.now() / 1000).toString())
      ),
    }),
    new xdr.ScMapEntry({
      key: xdr.ScVal.scvSymbol("appraised_value_usdc"),
      val: xdr.ScVal.scvI128(
        new xdr.Int128Parts({
          hi: xdr.Int64.fromString("0"),
          lo: xdr.Uint64.fromString(appraisedValueUsdc.toString()),
        })
      ),
    }),
    new xdr.ScMapEntry({
      key: xdr.ScVal.scvSymbol("rfid_tag"),
      val: xdr.ScVal.scvString(rfidTag),
    }),
    new xdr.ScMapEntry({
      key: xdr.ScVal.scvSymbol("weight_kg"),
      val: xdr.ScVal.scvU32(weightKg),
    }),
  ]);

  const tx = new TransactionBuilder(oracleAccount, {
    fee: BASE_FEE,
    networkPassphrase,
  })
    .addOperation(
      contract.call(
        "mint",
        nativeToScVal(farmerAddress, { type: "address" }),
        metadataScVal
      )
    )
    .setTimeout(30)
    .build();

  // Step 3: Simulate to get the footprint
  const simResult = await server.simulateTransaction(tx);
  if (SorobanRpc.Api.isSimulationError(simResult)) {
    throw new Error(`Soroban simulation failed: ${simResult.error}`);
  }

  const assembled = SorobanRpc.assembleTransaction(tx, simResult).build();

  // Step 4: Sign with oracle keypair
  assembled.sign(oracleKeypair);

  // Step 5: Submit
  const sendResult = await server.sendTransaction(assembled);
  if (sendResult.status === "ERROR") {
    throw new Error(
      `Mint transaction submission failed: ${JSON.stringify(sendResult.errorResult)}`
    );
  }

  // Step 6: Poll for confirmation and extract token_id
  let response = await server.getTransaction(sendResult.hash);
  let attempts = 0;
  while (
    response.status === SorobanRpc.Api.GetTransactionStatus.NOT_FOUND &&
    attempts < 20
  ) {
    await new Promise((r) => setTimeout(r, 2000));
    response = await server.getTransaction(sendResult.hash);
    attempts++;
  }

  if (response.status === SorobanRpc.Api.GetTransactionStatus.FAILED) {
    throw new Error("Mint transaction failed on-chain");
  }

  // Extract returned token_id from the contract return value
  let tokenId = 0n;
  if (
    response.status === SorobanRpc.Api.GetTransactionStatus.SUCCESS &&
    response.returnValue
  ) {
    try {
      const native = response.returnValue.value();
      tokenId = BigInt(String(native));
    } catch {
      // Non-critical — token_id can be queried separately
    }
  }

  return {
    approved: true,
    appraisedValueUsdc,
    txHash: sendResult.hash,
    tokenId,
  };
}
