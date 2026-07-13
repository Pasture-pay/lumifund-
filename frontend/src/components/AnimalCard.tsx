"use client";

import type { AnimalMetadata, HealthStatus } from "@/lib/contract";
import { formatUsdc } from "@/lib/contract";

// ── Badge helpers ─────────────────────────────────────────────────────────────

function HealthBadge({ status }: { status: HealthStatus }) {
  const classes: Record<HealthStatus, string> = {
    Healthy: "badge-healthy",
    UnderObservation: "badge-warning",
    Quarantined: "badge-danger",
  };
  const labels: Record<HealthStatus, string> = {
    Healthy: "✓ Healthy",
    UnderObservation: "⚠ Under Observation",
    Quarantined: "⛔ Quarantined",
  };
  return (
    <span className={classes[status]} role="status" aria-label={`Animal health: ${labels[status]}`}>
      {labels[status]}
    </span>
  );
}

// ── Props ─────────────────────────────────────────────────────────────────────

interface AnimalCardProps {
  /** Soroban token ID */
  tokenId: bigint;
  metadata: AnimalMetadata;
  /** Whether this NFT is currently locked as collateral */
  isCollateral?: boolean;
  /** Active loan principal, or null if no active loan */
  loanPrincipal?: bigint | null;
  /** Called when the user clicks "Borrow USDC" */
  onBorrow?: (tokenId: bigint) => void;
  /** Called when the user clicks "Repay Loan" */
  onRepay?: (tokenId: bigint) => void;
}

// ── Component ─────────────────────────────────────────────────────────────────

export default function AnimalCard({
  tokenId,
  metadata,
  isCollateral = false,
  loanPrincipal = null,
  onBorrow,
  onRepay,
}: AnimalCardProps) {
  const maxBorrow =
    (metadata.appraisedValueUsdc * 6000n) / 10000n; // 60% collateral factor

  const mintDate = new Date(Number(metadata.mintedAt) * 1000).toLocaleDateString(
    "en-US",
    { year: "numeric", month: "short", day: "numeric" }
  );

  return (
    <article
      className={`card flex flex-col gap-4 relative ${
        isCollateral ? "ring-2 ring-earth-400 ring-offset-2" : ""
      }`}
      aria-label={`Animal NFT #${tokenId}: ${metadata.breed}`}
    >
      {/* Collateral badge */}
      {isCollateral && (
        <div
          className="absolute top-3 right-3 bg-earth-500 text-white text-xs font-semibold px-2.5 py-1 rounded-full"
          aria-label="This NFT is locked as collateral"
        >
          🔒 Collateral
        </div>
      )}

      {/* Animal image placeholder */}
      <div
        className="w-full h-40 rounded-xl bg-pasture-100 flex items-center justify-center text-7xl"
        role="img"
        aria-label={`Illustration of a ${metadata.breed} cattle`}
      >
        🐄
      </div>

      {/* Token ID + breed */}
      <div>
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="font-bold text-pasture-900 text-lg leading-tight">
              {metadata.breed}
            </h3>
            <p className="text-xs text-earth-400 font-mono mt-0.5">
              Token #{tokenId.toString()} · RFID: {metadata.rfidTag}
            </p>
          </div>
          <HealthBadge status={metadata.healthStatus} />
        </div>
      </div>

      {/* Metadata grid */}
      <dl className="grid grid-cols-2 gap-3">
        <div className="bg-earth-50 rounded-lg p-3">
          <dt className="text-xs text-earth-400 uppercase tracking-wide mb-1">
            Weight
          </dt>
          <dd className="font-semibold text-pasture-800">
            {metadata.weightKg} kg
          </dd>
        </div>
        <div className="bg-earth-50 rounded-lg p-3">
          <dt className="text-xs text-earth-400 uppercase tracking-wide mb-1">
            Appraised Value
          </dt>
          <dd className="font-semibold text-pasture-800">
            ${formatUsdc(metadata.appraisedValueUsdc)} USDC
          </dd>
        </div>
        <div className="bg-earth-50 rounded-lg p-3">
          <dt className="text-xs text-earth-400 uppercase tracking-wide mb-1">
            Max Borrow
          </dt>
          <dd className="font-semibold text-stellar-700">
            ${formatUsdc(maxBorrow)} USDC
          </dd>
        </div>
        <div className="bg-earth-50 rounded-lg p-3">
          <dt className="text-xs text-earth-400 uppercase tracking-wide mb-1">
            Minted
          </dt>
          <dd className="font-semibold text-pasture-800 text-sm">{mintDate}</dd>
        </div>
      </dl>

      {/* Active loan info */}
      {loanPrincipal !== null && loanPrincipal > 0n && (
        <div className="rounded-xl bg-earth-100 border border-earth-200 p-3 flex items-center justify-between">
          <span className="text-xs text-earth-600">
            Active loan:&nbsp;
            <strong className="text-pasture-800">
              ${formatUsdc(loanPrincipal)} USDC
            </strong>
          </span>
          <span className="text-xs text-earth-400">12% APR</span>
        </div>
      )}

      {/* Action buttons */}
      <div className="flex gap-2 mt-auto">
        {!isCollateral && !loanPrincipal && onBorrow && (
          <button
            className="btn-primary flex-1"
            onClick={() => onBorrow(tokenId)}
            aria-label={`Borrow USDC against your ${metadata.breed} NFT #${tokenId}`}
          >
            💵 Borrow USDC
          </button>
        )}
        {isCollateral && loanPrincipal && onRepay && (
          <button
            className="btn-secondary flex-1"
            onClick={() => onRepay(tokenId)}
            aria-label={`Repay loan and reclaim your ${metadata.breed} NFT #${tokenId}`}
          >
            🔓 Repay Loan
          </button>
        )}
        {!onBorrow && !onRepay && (
          <p className="text-xs text-earth-400 text-center w-full py-2">
            Connect your wallet to manage this NFT.
          </p>
        )}
      </div>
    </article>
  );
}
