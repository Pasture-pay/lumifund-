/**
 * db.ts
 *
 * In-memory database for the LumiFund Oracle service.
 *
 * In production this would be replaced by a persistent store
 * (e.g. PostgreSQL via Prisma) with proper indexing and auditing.
 */

// ── Types ─────────────────────────────────────────────────────────────────────

export type VerificationStatus =
  | "pending"
  | "approved"
  | "rejected"
  | "minted";

export interface CattleRecord {
  id: string;
  farmerPublicKey: string;
  breed: string;
  weightKg: number;
  rfidTag: string;
  /** Appraised value in USDC (7 decimal stroops) */
  appraisedValueUsdc: bigint;
  status: VerificationStatus;
  /** Soroban token_id after minting — null until minted */
  tokenId: bigint | null;
  /** On-chain TX hash of the mint call */
  mintTxHash: string | null;
  submittedAt: Date;
  updatedAt: Date;
}

// ── In-memory store ───────────────────────────────────────────────────────────

const records = new Map<string, CattleRecord>();

let idCounter = 1;

// ── CRUD helpers ──────────────────────────────────────────────────────────────

export function createRecord(
  data: Omit<
    CattleRecord,
    "id" | "status" | "tokenId" | "mintTxHash" | "submittedAt" | "updatedAt"
  >
): CattleRecord {
  const id = `rec_${Date.now()}_${idCounter++}`;
  const record: CattleRecord = {
    ...data,
    id,
    status: "pending",
    tokenId: null,
    mintTxHash: null,
    submittedAt: new Date(),
    updatedAt: new Date(),
  };
  records.set(id, record);
  return record;
}

export function getRecord(id: string): CattleRecord | undefined {
  return records.get(id);
}

export function updateRecord(
  id: string,
  patch: Partial<Omit<CattleRecord, "id" | "submittedAt">>
): CattleRecord | undefined {
  const existing = records.get(id);
  if (!existing) return undefined;
  const updated: CattleRecord = {
    ...existing,
    ...patch,
    updatedAt: new Date(),
  };
  records.set(id, updated);
  return updated;
}

export function getAllRecords(): CattleRecord[] {
  return Array.from(records.values());
}

export function getRecordsByFarmer(farmerPublicKey: string): CattleRecord[] {
  return Array.from(records.values()).filter(
    (r) => r.farmerPublicKey === farmerPublicKey
  );
}

/**
 * Naive duplicate detection: same RFID tag & farmer cannot submit twice.
 */
export function hasDuplicateRfid(
  rfidTag: string,
  farmerPublicKey: string
): boolean {
  return Array.from(records.values()).some(
    (r) =>
      r.rfidTag === rfidTag &&
      r.farmerPublicKey === farmerPublicKey &&
      r.status !== "rejected"
  );
}
