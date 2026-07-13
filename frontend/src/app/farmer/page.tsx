"use client";

import { useCallback, useEffect, useState } from "react";
import WalletButton from "@/components/WalletButton";
import AnimalCard from "@/components/AnimalCard";
import BorrowModal from "@/components/BorrowModal";
import { useFreighter } from "@/lib/useFreighter";
import {
  livestockNftContract,
  lendingPoolContract,
  simulateAndSend,
  type AnimalMetadata,
} from "@/lib/contract";

// ── Types ─────────────────────────────────────────────────────────────────────

interface OwnedToken {
  tokenId: bigint;
  metadata: AnimalMetadata;
  isCollateral: boolean;
  loanPrincipal: bigint | null;
}

interface TokenizeFormData {
  breed: string;
  weightKg: string;
  rfidTag: string;
}

// ── Oracle API call (backend) ─────────────────────────────────────────────────

async function callOracleVerify(
  publicKey: string,
  formData: TokenizeFormData
): Promise<{ success: boolean; txHash?: string; error?: string }> {
  const response = await fetch(
    `${process.env.NEXT_PUBLIC_ORACLE_URL ?? "http://localhost:3001"}/api/verify-cattle`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        farmerPublicKey: publicKey,
        breed: formData.breed,
        weightKg: parseInt(formData.weightKg, 10),
        rfidTag: formData.rfidTag,
      }),
    }
  );
  if (!response.ok) {
    const err = await response.json().catch(() => ({ error: "Unknown error" }));
    return { success: false, error: (err as { error?: string }).error ?? "Oracle request failed" };
  }
  return response.json() as Promise<{ success: boolean; txHash?: string; error?: string }>;
}

// ── Component ─────────────────────────────────────────────────────────────────

export default function FarmerPage() {
  const { publicKey, signTransaction } = useFreighter();

  // NFT state
  const [tokens, setTokens] = useState<OwnedToken[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Tokenize form
  const [tokenizeForm, setTokenizeForm] = useState<TokenizeFormData>({
    breed: "",
    weightKg: "",
    rfidTag: "",
  });
  const [isTokenizing, setIsTokenizing] = useState(false);
  const [tokenizeStatus, setTokenizeStatus] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  // Borrow modal
  const [borrowModal, setBorrowModal] = useState<{
    tokenId: bigint;
    metadata: AnimalMetadata;
  } | null>(null);
  const [isBorrowing, setIsBorrowing] = useState(false);
  const [borrowError, setBorrowError] = useState<string | null>(null);

  // Load owned tokens
  const loadTokens = useCallback(async () => {
    if (!publicKey) return;
    setIsLoading(true);
    setLoadError(null);
    try {
      const tokenIds = await livestockNftContract.tokensOf(publicKey);
      const tokenData = await Promise.all(
        tokenIds.map(async (tokenId) => {
          const metadata = await livestockNftContract.getMetadata(publicKey, tokenId);
          // TODO: query pool for active loan per token
          return {
            tokenId,
            metadata,
            isCollateral: false,
            loanPrincipal: null,
          };
        })
      );
      setTokens(tokenData);
    } catch (err: unknown) {
      setLoadError(
        err instanceof Error ? err.message : "Failed to load your NFTs"
      );
    } finally {
      setIsLoading(false);
    }
  }, [publicKey]);

  useEffect(() => {
    loadTokens();
  }, [loadTokens]);

  // Tokenize (call oracle)
  const handleTokenize = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!publicKey) return;
    setIsTokenizing(true);
    setTokenizeStatus(null);
    try {
      const result = await callOracleVerify(publicKey, tokenizeForm);
      if (result.success) {
        setTokenizeStatus({
          type: "success",
          message: `Animal tokenized! TX: ${result.txHash ?? "pending"}`,
        });
        setTokenizeForm({ breed: "", weightKg: "", rfidTag: "" });
        // Reload tokens after short delay
        setTimeout(() => loadTokens(), 3000);
      } else {
        setTokenizeStatus({
          type: "error",
          message: result.error ?? "Verification failed",
        });
      }
    } catch (err: unknown) {
      setTokenizeStatus({
        type: "error",
        message: err instanceof Error ? err.message : "Network error",
      });
    } finally {
      setIsTokenizing(false);
    }
  };

  // Borrow
  const handleBorrowConfirm = async (tokenId: bigint, amountUsdc: bigint) => {
    if (!publicKey) return;
    setIsBorrowing(true);
    setBorrowError(null);
    try {
      const txXdr = await lendingPoolContract.buildBorrowTx(
        publicKey,
        tokenId,
        amountUsdc
      );
      await simulateAndSend(txXdr, signTransaction);
      setBorrowModal(null);
      await loadTokens();
    } catch (err: unknown) {
      setBorrowError(
        err instanceof Error ? err.message : "Transaction failed"
      );
    } finally {
      setIsBorrowing(false);
    }
  };

  // Repay
  const handleRepay = async (tokenId: bigint) => {
    if (!publicKey) return;
    try {
      const txXdr = await lendingPoolContract.buildRepayTx(publicKey, tokenId);
      await simulateAndSend(txXdr, signTransaction);
      await loadTokens();
    } catch (err: unknown) {
      setLoadError(err instanceof Error ? err.message : "Repay failed");
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      {/* Page header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-8">
        <div>
          <h1 className="text-3xl font-bold text-pasture-900">
            🌾 Farmer Portal
          </h1>
          <p className="text-earth-500 mt-1">
            Tokenize your livestock and borrow USDC against your animals.
          </p>
        </div>
        <WalletButton />
      </div>

      {!publicKey ? (
        /* Not connected */
        <div className="card text-center py-16">
          <span className="text-5xl mb-4 block">🔐</span>
          <h2 className="text-xl font-semibold text-pasture-800 mb-2">
            Connect Your Wallet
          </h2>
          <p className="text-earth-500 mb-6 max-w-sm mx-auto">
            Connect your Freighter wallet to view your livestock NFTs and access loans.
          </p>
          <WalletButton className="justify-center" />
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Left: Tokenize form */}
          <aside className="lg:col-span-1">
            <div className="card sticky top-24">
              <h2 className="text-lg font-bold text-pasture-900 mb-1">
                🐄 Tokenize an Animal
              </h2>
              <p className="text-sm text-earth-500 mb-5">
                Submit your animal's details for oracle verification. Once approved,
                an NFT is minted to your wallet.
              </p>

              <form onSubmit={handleTokenize} noValidate className="space-y-4">
                <div>
                  <label htmlFor="breed" className="block text-sm font-medium text-pasture-800 mb-1">
                    Breed
                  </label>
                  <select
                    id="breed"
                    value={tokenizeForm.breed}
                    onChange={(e) =>
                      setTokenizeForm((f) => ({ ...f, breed: e.target.value }))
                    }
                    className="input-field"
                    required
                    disabled={isTokenizing}
                  >
                    <option value="">Select breed…</option>
                    {["Angus", "Hereford", "Brahman", "Simmental", "Charolais", "Holstein", "Shorthorn"].map(
                      (b) => (
                        <option key={b} value={b}>
                          {b}
                        </option>
                      )
                    )}
                  </select>
                </div>

                <div>
                  <label htmlFor="weight" className="block text-sm font-medium text-pasture-800 mb-1">
                    Weight (kg)
                  </label>
                  <input
                    id="weight"
                    type="number"
                    min="50"
                    max="1500"
                    placeholder="e.g. 450"
                    value={tokenizeForm.weightKg}
                    onChange={(e) =>
                      setTokenizeForm((f) => ({ ...f, weightKg: e.target.value }))
                    }
                    className="input-field"
                    required
                    disabled={isTokenizing}
                  />
                </div>

                <div>
                  <label htmlFor="rfid" className="block text-sm font-medium text-pasture-800 mb-1">
                    RFID Tag
                  </label>
                  <input
                    id="rfid"
                    type="text"
                    placeholder="e.g. RFID-TX-2025-001"
                    value={tokenizeForm.rfidTag}
                    onChange={(e) =>
                      setTokenizeForm((f) => ({ ...f, rfidTag: e.target.value }))
                    }
                    className="input-field font-mono"
                    required
                    disabled={isTokenizing}
                  />
                </div>

                <button
                  type="submit"
                  disabled={
                    isTokenizing ||
                    !tokenizeForm.breed ||
                    !tokenizeForm.weightKg ||
                    !tokenizeForm.rfidTag
                  }
                  className="btn-primary w-full"
                  aria-busy={isTokenizing}
                >
                  {isTokenizing ? (
                    <>
                      <svg className="animate-spin w-4 h-4" xmlns="http://www.w3.org/2000/svg"
                        fill="none" viewBox="0 0 24 24" aria-hidden="true">
                        <circle className="opacity-25" cx="12" cy="12" r="10"
                          stroke="currentColor" strokeWidth="4" />
                        <path className="opacity-75" fill="currentColor"
                          d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                      </svg>
                      Verifying with Oracle…
                    </>
                  ) : (
                    "Submit for Verification"
                  )}
                </button>
              </form>

              {tokenizeStatus && (
                <div
                  className={`mt-4 p-3 rounded-xl text-sm ${
                    tokenizeStatus.type === "success"
                      ? "bg-pasture-50 border border-pasture-200 text-pasture-800"
                      : "bg-red-50 border border-red-200 text-red-700"
                  }`}
                  role="status"
                  aria-live="polite"
                >
                  {tokenizeStatus.type === "success" ? "✅" : "❌"}{" "}
                  {tokenizeStatus.message}
                </div>
              )}
            </div>
          </aside>

          {/* Right: NFT grid */}
          <main className="lg:col-span-2">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-pasture-900">
                Your Livestock NFTs
              </h2>
              <button
                onClick={loadTokens}
                disabled={isLoading}
                className="btn-secondary text-xs px-3 py-2"
                aria-label="Refresh NFT list"
              >
                {isLoading ? "Loading…" : "↻ Refresh"}
              </button>
            </div>

            {loadError && (
              <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-sm text-red-700 mb-4" role="alert">
                {loadError}
              </div>
            )}

            {isLoading ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="card animate-pulse">
                    <div className="w-full h-40 bg-earth-100 rounded-xl mb-4" />
                    <div className="h-4 bg-earth-100 rounded w-3/4 mb-2" />
                    <div className="h-3 bg-earth-100 rounded w-1/2" />
                  </div>
                ))}
              </div>
            ) : tokens.length === 0 ? (
              <div className="card text-center py-16">
                <span className="text-5xl mb-4 block">🐄</span>
                <h3 className="text-lg font-semibold text-pasture-800 mb-2">
                  No Livestock NFTs Yet
                </h3>
                <p className="text-earth-500 text-sm max-w-xs mx-auto">
                  Submit your first animal for verification using the form on the left.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                {tokens.map((token) => (
                  <AnimalCard
                    key={token.tokenId.toString()}
                    tokenId={token.tokenId}
                    metadata={token.metadata}
                    isCollateral={token.isCollateral}
                    loanPrincipal={token.loanPrincipal}
                    onBorrow={(id) => {
                      setBorrowModal({ tokenId: id, metadata: token.metadata });
                      setBorrowError(null);
                    }}
                    onRepay={token.isCollateral ? handleRepay : undefined}
                  />
                ))}
              </div>
            )}
          </main>
        </div>
      )}

      {/* Borrow Modal */}
      {borrowModal && (
        <BorrowModal
          tokenId={borrowModal.tokenId}
          metadata={borrowModal.metadata}
          isOpen={true}
          isTxPending={isBorrowing}
          txError={borrowError}
          onClose={() => {
            setBorrowModal(null);
            setBorrowError(null);
          }}
          onConfirm={handleBorrowConfirm}
        />
      )}
    </div>
  );
}
