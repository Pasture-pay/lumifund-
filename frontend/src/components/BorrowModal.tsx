"use client";

import { useEffect, useRef, useState } from "react";
import type { AnimalMetadata } from "@/lib/contract";
import { formatUsdc, parseUsdc } from "@/lib/contract";

// ── Props ─────────────────────────────────────────────────────────────────────

interface BorrowModalProps {
  tokenId: bigint;
  metadata: AnimalMetadata;
  isOpen: boolean;
  isTxPending: boolean;
  txError: string | null;
  onClose: () => void;
  onConfirm: (tokenId: bigint, amountUsdc: bigint) => void;
}

// ── Constants ─────────────────────────────────────────────────────────────────

const COLLATERAL_FACTOR = 0.6; // 60%
const ANNUAL_RATE_PCT = 12;    // 12% APR

// ── Helpers ───────────────────────────────────────────────────────────────────

function estimateInterest(principalUsdc: number, daysElapsed: number): number {
  return (principalUsdc * ANNUAL_RATE_PCT * daysElapsed) / (100 * 365);
}

// ── Component ─────────────────────────────────────────────────────────────────

export default function BorrowModal({
  tokenId,
  metadata,
  isOpen,
  isTxPending,
  txError,
  onClose,
  onConfirm,
}: BorrowModalProps) {
  const overlayRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const maxBorrowDecimal =
    (Number(metadata.appraisedValueUsdc) / 10_000_000) * COLLATERAL_FACTOR;

  const [amount, setAmount] = useState<string>(maxBorrowDecimal.toFixed(2));
  const [inputError, setInputError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setAmount(maxBorrowDecimal.toFixed(2));
      setInputError(null);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [isOpen, maxBorrowDecimal]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [isOpen, onClose]);

  const handleOverlayClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.target === overlayRef.current) onClose();
  };

  const validate = (value: string): boolean => {
    const parsed = parseFloat(value);
    if (isNaN(parsed) || parsed <= 0) {
      setInputError("Please enter a valid positive amount.");
      return false;
    }
    if (parsed > maxBorrowDecimal) {
      setInputError(
        `Amount exceeds the 60% collateral limit of $${maxBorrowDecimal.toFixed(2)} USDC.`
      );
      return false;
    }
    setInputError(null);
    return true;
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setAmount(e.target.value);
    if (inputError) validate(e.target.value);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate(amount)) return;
    onConfirm(tokenId, parseUsdc(amount));
  };

  const amountNum = parseFloat(amount) || 0;
  const interest30d = estimateInterest(amountNum, 30);
  const interest180d = estimateInterest(amountNum, 180);
  const repayment180d = amountNum + interest180d;

  if (!isOpen) return null;

  return (
    <div
      ref={overlayRef}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
      onClick={handleOverlayClick}
      role="dialog"
      aria-modal="true"
      aria-labelledby="borrow-modal-title"
    >
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg overflow-hidden">
        {/* Header */}
        <div className="bg-hero-gradient text-white px-6 py-5 flex items-center justify-between">
          <div>
            <h2 id="borrow-modal-title" className="text-lg font-bold">
              Borrow USDC
            </h2>
            <p className="text-sm text-pasture-200 mt-0.5">
              {metadata.breed} · Token #{tokenId.toString()}
            </p>
          </div>
          <button
            onClick={onClose}
            disabled={isTxPending}
            className="text-pasture-200 hover:text-white transition-colors p-1 rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-pasture-300"
            aria-label="Close modal"
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24"
              fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
              aria-hidden="true">
              <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleSubmit} noValidate>
          <div className="px-6 py-5 space-y-5">
            {/* Collateral info */}
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-earth-50 rounded-xl p-3">
                <p className="text-xs text-earth-400 uppercase tracking-wide mb-1">Appraised Value</p>
                <p className="font-semibold text-pasture-800">
                  ${formatUsdc(metadata.appraisedValueUsdc)} USDC
                </p>
              </div>
              <div className="bg-pasture-50 rounded-xl p-3">
                <p className="text-xs text-earth-400 uppercase tracking-wide mb-1">Max Borrow (60% LTV)</p>
                <p className="font-semibold text-pasture-700">
                  ${maxBorrowDecimal.toFixed(2)} USDC
                </p>
              </div>
            </div>

            {/* Amount input */}
            <div>
              <label htmlFor="borrow-amount" className="block text-sm font-medium text-pasture-800 mb-2">
                Borrow Amount (USDC)
              </label>
              <div className="relative">
                <input
                  ref={inputRef}
                  id="borrow-amount"
                  type="number"
                  step="0.01"
                  min="0.01"
                  max={maxBorrowDecimal.toFixed(2)}
                  value={amount}
                  onChange={handleChange}
                  onBlur={() => validate(amount)}
                  disabled={isTxPending}
                  className="input-field pr-16"
                  placeholder={`Up to ${maxBorrowDecimal.toFixed(2)}`}
                  aria-describedby={inputError ? "borrow-amount-error" : "borrow-amount-hint"}
                  aria-invalid={inputError !== null}
                />
                <span className="absolute right-4 top-1/2 -translate-y-1/2 text-sm text-earth-400 font-medium pointer-events-none">
                  USDC
                </span>
              </div>
              <input
                type="range"
                min="1"
                max={maxBorrowDecimal.toFixed(2)}
                step="1"
                value={amountNum || 1}
                onChange={(e) => setAmount(e.target.value)}
                disabled={isTxPending}
                className="w-full mt-3 accent-pasture-600"
                aria-label="Adjust borrow amount"
              />
              <div className="flex justify-between text-xs text-earth-400 mt-1">
                <span>$1</span>
                <span>${maxBorrowDecimal.toFixed(0)}</span>
              </div>
              {inputError ? (
                <p id="borrow-amount-error" className="text-xs text-red-600 mt-1.5" role="alert">
                  {inputError}
                </p>
              ) : (
                <p id="borrow-amount-hint" className="text-xs text-earth-400 mt-1.5">
                  You may borrow up to 60% of the appraised value.
                </p>
              )}
            </div>

            {/* Loan summary */}
            <div className="bg-earth-50 rounded-xl p-4 space-y-2 text-sm">
              <h3 className="font-semibold text-pasture-800 mb-1">Loan Summary</h3>
              <div className="flex justify-between text-earth-600">
                <span>Principal</span>
                <span className="font-medium text-pasture-800">${amountNum.toFixed(2)} USDC</span>
              </div>
              <div className="flex justify-between text-earth-600">
                <span>Annual Rate</span>
                <span className="font-medium text-pasture-800">12% APR</span>
              </div>
              <div className="flex justify-between text-earth-600">
                <span>Est. Interest (30d)</span>
                <span className="font-medium text-pasture-800">~${interest30d.toFixed(2)} USDC</span>
              </div>
              <div className="flex justify-between text-earth-600">
                <span>Loan Duration</span>
                <span className="font-medium text-pasture-800">180 days max</span>
              </div>
              <div className="border-t border-earth-200 pt-2 flex justify-between font-semibold">
                <span className="text-pasture-800">Max Repayment (180d)</span>
                <span className="text-stellar-700">~${repayment180d.toFixed(2)} USDC</span>
              </div>
            </div>

            {/* Warning */}
            <div className="flex gap-2 bg-yellow-50 border border-yellow-200 rounded-xl p-3 text-xs text-yellow-800">
              <span aria-hidden="true">⚠️</span>
              <p>
                Your NFT will be locked as collateral until the loan is repaid.
                Failure to repay within 180 days triggers liquidation.
              </p>
            </div>

            {/* TX Error */}
            {txError && (
              <div className="bg-red-50 border border-red-200 rounded-xl p-3 text-sm text-red-700" role="alert">
                <strong>Transaction failed:</strong> {txError}
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="px-6 pb-6 flex gap-3">
            <button type="button" onClick={onClose} disabled={isTxPending} className="btn-secondary flex-1">
              Cancel
            </button>
            <button
              type="submit"
              disabled={isTxPending || !!inputError}
              className="btn-primary flex-1"
              aria-busy={isTxPending}
            >
              {isTxPending ? (
                <>
                  <svg className="animate-spin w-4 h-4" xmlns="http://www.w3.org/2000/svg"
                    fill="none" viewBox="0 0 24 24" aria-hidden="true">
                    <circle className="opacity-25" cx="12" cy="12" r="10"
                      stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor"
                      d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                  </svg>
                  Submitting…
                </>
              ) : (
                "Confirm Borrow"
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
