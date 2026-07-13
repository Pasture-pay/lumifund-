/**
 * main.ts
 *
 * LumiFund Oracle Service
 * -----------------------
 * Express.js REST API that bridges physical livestock verification to
 * the Stellar blockchain. Exposes:
 *
 *   POST /api/verify-cattle  → Verify animal, mint Livestock NFT
 *   GET  /api/status/:id     → Poll verification status by record ID
 *   GET  /api/records/:pk    → List all records for a farmer public key
 *   GET  /healthz            → Health check
 */

import "dotenv/config";
import express, { Request, Response, NextFunction } from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import { z, ZodError } from "zod";

import { verifyAndMint } from "./oracle/vet_service.js";
import {
  createRecord,
  getRecord,
  getRecordsByFarmer,
  hasDuplicateRfid,
  updateRecord,
} from "./db.js";

// ── App Setup ─────────────────────────────────────────────────────────────────

const app = express();
const PORT = parseInt(process.env.PORT ?? "3001", 10);

// Security middleware
app.use(helmet());
app.use(
  cors({
    origin: process.env.FRONTEND_URL ?? "http://localhost:3000",
    methods: ["GET", "POST", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  })
);
app.use(express.json({ limit: "50kb" }));

// Rate limiting — prevent oracle abuse
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 50,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many requests. Please try again later." },
});
app.use("/api", apiLimiter);

// ── Input Validation Schemas ──────────────────────────────────────────────────

const VerifyCattleSchema = z.object({
  /** Farmer's Stellar public key (G...) */
  farmerPublicKey: z
    .string()
    .regex(/^G[A-Z0-9]{55}$/, "Must be a valid Stellar public key"),
  breed: z.enum([
    "Angus",
    "Hereford",
    "Brahman",
    "Simmental",
    "Charolais",
    "Holstein",
    "Shorthorn",
  ]),
  weightKg: z
    .number()
    .int()
    .min(50, "Weight must be at least 50 kg")
    .max(1500, "Weight cannot exceed 1500 kg"),
  rfidTag: z
    .string()
    .min(5)
    .max(64)
    .regex(/^[A-Z0-9\-]+$/, "RFID tag must contain only uppercase letters, digits, and hyphens"),
});

type VerifyCattleBody = z.infer<typeof VerifyCattleSchema>;

// ── Routes ────────────────────────────────────────────────────────────────────

/**
 * Health check
 */
app.get("/healthz", (_req: Request, res: Response) => {
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

/**
 * POST /api/verify-cattle
 *
 * Accepts animal metadata, runs simulated vet verification,
 * then mints a Livestock NFT on-chain via the oracle keypair.
 */
app.post(
  "/api/verify-cattle",
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const body = VerifyCattleSchema.parse(req.body) as VerifyCattleBody;

      // Duplicate RFID guard
      if (hasDuplicateRfid(body.rfidTag, body.farmerPublicKey)) {
        res.status(409).json({
          error: `RFID tag ${body.rfidTag} has already been registered for this farmer.`,
        });
        return;
      }

      // Create a pending record
      const record = createRecord({
        farmerPublicKey: body.farmerPublicKey,
        breed: body.breed,
        weightKg: body.weightKg,
        rfidTag: body.rfidTag,
        appraisedValueUsdc: 0n, // will be set after vet approval
      });

      // Run async verification + mint
      // We respond immediately with 202 Accepted so the client can poll.
      res.status(202).json({
        success: true,
        recordId: record.id,
        message: "Verification started. Poll /api/status/:id for updates.",
      });

      // Background processing — no await intentional here
      processVerification(record.id, body).catch((err: unknown) => {
        console.error(`[Oracle] Verification error for ${record.id}:`, err);
        updateRecord(record.id, { status: "rejected" });
      });
    } catch (err: unknown) {
      next(err);
    }
  }
);

/**
 * GET /api/status/:id
 *
 * Returns the current status of a cattle verification record.
 */
app.get(
  "/api/status/:id",
  (req: Request, res: Response, next: NextFunction): void => {
    try {
      const record = getRecord(req.params["id"] ?? "");
      if (!record) {
        res.status(404).json({ error: "Record not found" });
        return;
      }
      res.json({
        id: record.id,
        status: record.status,
        breed: record.breed,
        weightKg: record.weightKg,
        rfidTag: record.rfidTag,
        appraisedValueUsdc: record.appraisedValueUsdc.toString(),
        tokenId: record.tokenId?.toString() ?? null,
        mintTxHash: record.mintTxHash,
        submittedAt: record.submittedAt.toISOString(),
        updatedAt: record.updatedAt.toISOString(),
      });
    } catch (err: unknown) {
      next(err);
    }
  }
);

/**
 * GET /api/records/:farmerPublicKey
 *
 * Returns all records submitted by a given farmer.
 */
app.get(
  "/api/records/:farmerPublicKey",
  (req: Request, res: Response, next: NextFunction): void => {
    try {
      const pk = req.params["farmerPublicKey"] ?? "";
      if (!/^G[A-Z0-9]{55}$/.test(pk)) {
        res.status(400).json({ error: "Invalid Stellar public key" });
        return;
      }
      const records = getRecordsByFarmer(pk).map((r) => ({
        id: r.id,
        status: r.status,
        breed: r.breed,
        weightKg: r.weightKg,
        rfidTag: r.rfidTag,
        appraisedValueUsdc: r.appraisedValueUsdc.toString(),
        tokenId: r.tokenId?.toString() ?? null,
        mintTxHash: r.mintTxHash,
        submittedAt: r.submittedAt.toISOString(),
      }));
      res.json({ records });
    } catch (err: unknown) {
      next(err);
    }
  }
);

// ── Background task ───────────────────────────────────────────────────────────

async function processVerification(
  recordId: string,
  body: VerifyCattleBody
): Promise<void> {
  console.log(`[Oracle] Processing verification for record ${recordId}…`);

  const result = await verifyAndMint({
    farmerPublicKey: body.farmerPublicKey,
    breed: body.breed,
    weightKg: body.weightKg,
    rfidTag: body.rfidTag,
  });

  if (!result.approved) {
    updateRecord(recordId, { status: "rejected" });
    console.log(`[Oracle] Record ${recordId} rejected: ${result.reason}`);
    return;
  }

  updateRecord(recordId, {
    status: "minted",
    appraisedValueUsdc: result.appraisedValueUsdc,
    tokenId: result.tokenId,
    mintTxHash: result.txHash,
  });

  console.log(
    `[Oracle] Record ${recordId} minted! token_id=${result.tokenId} tx=${result.txHash}`
  );
}

// ── Global Error Handler ──────────────────────────────────────────────────────

app.use(
  (
    err: unknown,
    _req: Request,
    res: Response,
    _next: NextFunction
  ): void => {
    if (err instanceof ZodError) {
      res.status(400).json({
        error: "Validation failed",
        details: err.errors.map((e) => ({
          field: e.path.join("."),
          message: e.message,
        })),
      });
      return;
    }

    const message =
      err instanceof Error ? err.message : "Internal server error";
    console.error("[Oracle] Unhandled error:", err);
    res.status(500).json({ error: message });
  }
);

// ── Start Server ──────────────────────────────────────────────────────────────

app.listen(PORT, () => {
  console.log(`
╔══════════════════════════════════════════════════╗
║         LumiFund Oracle Service v0.1.0           ║
║  Livestock verification bridge for Stellar/      ║
║  Soroban — bridging physical cattle to DeFi     ║
╠══════════════════════════════════════════════════╣
║  Listening on: http://localhost:${PORT.toString().padEnd(19)}║
║  Network:      ${(process.env.STELLAR_NETWORK ?? "testnet").padEnd(34)}║
╚══════════════════════════════════════════════════╝
  `);
});

export default app;
