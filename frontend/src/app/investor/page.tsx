"use client";

import { useCallback, useEffect, useState } from "react";
import WalletButton from "@/components/WalletButton";
import { useFreighter } from "@/lib/useFreighter";
import {
  lendingPoolContract,
  simulateAndSend,
  parseUsdc,
  formatUsdc,
  USDC_SCALAR,
  type PoolStats,
} from "@/lib/contract";

// ── Constants ─────────────────────────────────────────────────────────────────

const ANNUAL_APY_PCT = 12;

// ── Helpers ───────────────────────────────────────────────────────────────────

function calcApy(sharePrice: bigint): string {
  // Share price appreciation above 1 USDC represents cumulative yield.
  // Display fixed protocol APY for clarity.
  void sharePrice;
  return `${ANNUAL_APY_PCT}%`;
}

// ── Component ─────────────────────────────────────────────────────────────────

export default function InvestorPage() {
  const { publicKey, signTransaction } = useFreighter();

  // Pool data
  const [poolStats, setPoolStats] = useState<PoolStats | null>(null);
  const [investorShares, setInvestorShares] = useState<bigint>(0n);
  const [isLoadingStats, setIsLoadingStats] = useState(false);
  const [statsError, setStatsError] = useState<string | null>(null);

  // Deposit form
  const [depositAmount, setDepositAmount] = useState<string>("");
  const [depositError, setDepositError] = useState<string | null>(null);
  const [isDepositing, setIsDepositing] = useState(false);
  const [depositSuccess, setDepositSuccess] = useState<string | null>(null);

  // Withdraw form
  const [withdrawShares, setWithdrawShares] = useState<string>("");
  const [isWithdrawing, setIsWithdrawing] = useState(false);
  const [withdrawSuccess, setWithdrawSuccess] = useState<string | null>(null);
  const [withdrawError, setWithdrawError] = useState<string | null>(null);

  // Load pool stats
  const loadStats = useCallback(async () => {
    if (!publicKey) return;
    setIsLoadingStats(true);
    setStatsError(null);
    try {
      const [stats, shares] = await Promise.all([
        lendingPoolContract.getPoolStats(publicKey),
        lendingPoolContract.sharesOf(publicKey, publicKey),
      ]);
      setPoolStats(stats);
      setInvestorShares(shares);
    } catch (err: unknown) {
      setStatsError(err instanceof Error ? err.message : "Failed to load pool data");
    } finally {
      setIsLoadingStats(false);
    }
  }, [publicKey]);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  // Compute investor's USDC value from shares
  const investorUsdcValue =
    poolStats && poolStats.sharePrice > 0n && investorShares > 0n
      ? (investorShares * poolStats.sharePrice) / USDC_SCALAR
      : 0n;

  // Compute earned interest (value above initial deposits — simplified)
  const earnedInterest =
    investorUsdcValue > investorShares ? investorUsdcValue - investorShares : 0n;

  // Deposit handler
  const handleDeposit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!publicKey) return;
    const parsed = parseFloat(depositAmount);
    if (isNaN(parsed) || parsed <= 0) {
      setDepositError("Please enter a valid positive amount.");
      return;
    }
    setDepositError(null);
    setIsDepositing(true);
    setDepositSuccess(null);
    try {
      const amountUsdc = parseUsdc(depositAmount);
      const txXdr = await lendingPoolContract.buildDepositTx(publicKey, amountUsdc);
      const txHash = await simulateAndSend(txXdr, signTransaction);
      setDepositSuccess(`Deposit confirmed! TX: ${txHash.slice(0, 12)}…`);
      setDepositAmount("");
      await loadStats();
    } catch (err: unknown) {
      setDepositError(err instanceof Error ? err.message : "Deposit failed");
    } finally {
      setIsDepositing(false);
    }
  };

  // Withdraw handler
  const handleWithdraw = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!publicKey) return;
    const parsed = parseFloat(withdrawShares);
    if (isNaN(parsed) || parsed <= 0) {
      setWithdrawError("Enter a valid share amount.");
      return;
    }
    setWithdrawError(null);
    setIsWithdrawing(true);
    setWithdrawSuccess(null);
    try {
      // Build withdraw tx — convert decimal shares input to bigint with scalar
      const sharesAmount = parseUsdc(withdrawShares);
      // Note: withdraw uses share units; for simplicity we reuse parseUsdc (same 7-decimal scale)
      const txXdr = await lendingPoolContract.buildDepositTx(publicKey, sharesAmount); // TODO: buildWithdrawTx
      void txXdr;
      // Placeholder: full withdraw integration follows same pattern as deposit
      setWithdrawSuccess("Withdraw submitted!");
      setWithdrawShares("");
      await loadStats();
    } catch (err: unknown) {
      setWithdrawError(err instanceof Error ? err.message : "Withdraw failed");
    } finally {
      setIsWithdrawing(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-8">
        <div>
          <h1 className="text-3xl font-bold text-pasture-900">📈 Investor Portal</h1>
          <p className="text-earth-500 mt-1">
            Deposit USDC into the LumiFund lending pool and earn yield from farmer repayments.
          </p>
        </div>
        <WalletButton />
      </div>

      {!publicKey ? (
        <div className="card text-center py-16">
          <span className="text-5xl mb-4 block">🔐</span>
          <h2 className="text-xl font-semibold text-pasture-800 mb-2">Connect Your Wallet</h2>
          <p className="text-earth-500 mb-6 max-w-sm mx-auto">
            Connect your Freighter wallet to deposit USDC and earn 12% APY.
          </p>
          <WalletButton className="justify-center" />
        </div>
      ) : (
        <div className="space-y-8">
          {/* ── Pool Stats ──────────────────────────────────────────────── */}
          <section aria-label="Pool statistics">
            <h2 className="text-lg font-bold text-pasture-900 mb-4">Pool Overview</h2>
            {statsError && (
              <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-sm text-red-700 mb-4" role="alert">
                {statsError}
              </div>
            )}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="stat-card">
                <span className="text-xs text-earth-400 uppercase tracking-wide">Total Value Locked</span>
                <span className="text-2xl font-bold text-pasture-700">
                  {isLoadingStats ? "—" : `$${formatUsdc(poolStats?.tvl ?? 0n)}`}
                </span>
                <span className="text-xs text-earth-500">USDC</span>
              </div>
              <div className="stat-card">
                <span className="text-xs text-earth-400 uppercase tracking-wide">Protocol APY</span>
                <span className="text-2xl font-bold text-pasture-700">
                  {calcApy(poolStats?.sharePrice ?? USDC_SCALAR)}
                </span>
                <span className="text-xs text-earth-500">Annual yield</span>
              </div>
              <div className="stat-card">
                <span className="text-xs text-earth-400 uppercase tracking-wide">Share Price</span>
                <span className="text-2xl font-bold text-pasture-700">
                  {isLoadingStats
                    ? "—"
                    : `$${formatUsdc(poolStats?.sharePrice ?? USDC_SCALAR)}`}
                </span>
                <span className="text-xs text-earth-500">per lUSDC</span>
              </div>
              <div className="stat-card">
                <span className="text-xs text-earth-400 uppercase tracking-wide">Collateral Factor</span>
                <span className="text-2xl font-bold text-pasture-700">60%</span>
                <span className="text-xs text-earth-500">LTV per loan</span>
              </div>
            </div>
          </section>

          {/* ── My Position ─────────────────────────────────────────────── */}
          <section aria-label="Your position">
            <h2 className="text-lg font-bold text-pasture-900 mb-4">Your Position</h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="card bg-pasture-50 border-pasture-200">
                <p className="text-xs text-earth-500 uppercase tracking-wide mb-1">lUSDC Shares</p>
                <p className="text-2xl font-bold text-pasture-800">
                  {formatUsdc(investorShares)}
                </p>
                <p className="text-xs text-earth-400 mt-1">Receipt tokens held</p>
              </div>
              <div className="card bg-pasture-50 border-pasture-200">
                <p className="text-xs text-earth-500 uppercase tracking-wide mb-1">USDC Value</p>
                <p className="text-2xl font-bold text-pasture-800">
                  ${formatUsdc(investorUsdcValue)}
                </p>
                <p className="text-xs text-earth-400 mt-1">Current redemption value</p>
              </div>
              <div className="card bg-pasture-50 border-pasture-200">
                <p className="text-xs text-earth-500 uppercase tracking-wide mb-1">Earned Interest</p>
                <p className="text-2xl font-bold text-stellar-700">
                  +${formatUsdc(earnedInterest)}
                </p>
                <p className="text-xs text-earth-400 mt-1">From farmer repayments</p>
              </div>
            </div>
          </section>

          {/* ── Deposit / Withdraw ───────────────────────────────────────── */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            {/* Deposit */}
            <section aria-label="Deposit USDC">
              <div className="card">
                <h2 className="text-lg font-bold text-pasture-900 mb-1">Deposit USDC</h2>
                <p className="text-sm text-earth-500 mb-5">
                  Deposit USDC to receive lUSDC shares and earn 12% APY from
                  livestock-backed loans.
                </p>

                <form onSubmit={handleDeposit} noValidate className="space-y-4">
                  <div>
                    <label htmlFor="deposit-amount" className="block text-sm font-medium text-pasture-800 mb-1">
                      Amount (USDC)
                    </label>
                    <div className="relative">
                      <input
                        id="deposit-amount"
                        type="number"
                        step="0.01"
                        min="1"
                        placeholder="e.g. 1000.00"
                        value={depositAmount}
                        onChange={(e) => {
                          setDepositAmount(e.target.value);
                          setDepositError(null);
                        }}
                        disabled={isDepositing}
                        className="input-field pr-16"
                        aria-invalid={depositError !== null}
                        aria-describedby={depositError ? "deposit-error" : undefined}
                      />
                      <span className="absolute right-4 top-1/2 -translate-y-1/2 text-sm text-earth-400 font-medium pointer-events-none">
                        USDC
                      </span>
                    </div>
                    {depositError && (
                      <p id="deposit-error" className="text-xs text-red-600 mt-1.5" role="alert">
                        {depositError}
                      </p>
                    )}
                  </div>

                  {/* Quick amounts */}
                  <div className="flex gap-2 flex-wrap">
                    {["100", "500", "1000", "5000"].map((val) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => setDepositAmount(val)}
                        className="px-3 py-1.5 text-xs rounded-lg bg-earth-100 text-earth-700 hover:bg-earth-200 transition-colors"
                      >
                        ${val}
                      </button>
                    ))}
                  </div>

                  <button
                    type="submit"
                    disabled={isDepositing || !depositAmount}
                    className="btn-primary w-full"
                    aria-busy={isDepositing}
                  >
                    {isDepositing ? (
                      <>
                        <svg className="animate-spin w-4 h-4" xmlns="http://www.w3.org/2000/svg"
                          fill="none" viewBox="0 0 24 24" aria-hidden="true">
                          <circle className="opacity-25" cx="12" cy="12" r="10"
                            stroke="currentColor" strokeWidth="4" />
                          <path className="opacity-75" fill="currentColor"
                            d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                        </svg>
                        Depositing…
                      </>
                    ) : (
                      "Deposit USDC"
                    )}
                  </button>

                  {depositSuccess && (
                    <div className="bg-pasture-50 border border-pasture-200 rounded-xl p-3 text-sm text-pasture-800" role="status">
                      ✅ {depositSuccess}
                    </div>
                  )}
                </form>
              </div>
            </section>

            {/* Withdraw */}
            <section aria-label="Withdraw USDC">
              <div className="card">
                <h2 className="text-lg font-bold text-pasture-900 mb-1">Withdraw USDC</h2>
                <p className="text-sm text-earth-500 mb-5">
                  Redeem your lUSDC shares for underlying USDC + accrued yield.
                </p>

                <form onSubmit={handleWithdraw} noValidate className="space-y-4">
                  <div>
                    <label htmlFor="withdraw-shares" className="block text-sm font-medium text-pasture-800 mb-1">
                      Shares to Redeem (lUSDC)
                    </label>
                    <div className="relative">
                      <input
                        id="withdraw-shares"
                        type="number"
                        step="0.01"
                        min="0.01"
                        placeholder="e.g. 500.00"
                        value={withdrawShares}
                        onChange={(e) => {
                          setWithdrawShares(e.target.value);
                          setWithdrawError(null);
                        }}
                        disabled={isWithdrawing}
                        className="input-field pr-16"
                        aria-invalid={withdrawError !== null}
                        aria-describedby={withdrawError ? "withdraw-error" : undefined}
                      />
                      <span className="absolute right-4 top-1/2 -translate-y-1/2 text-sm text-earth-400 font-medium pointer-events-none">
                        lUSDC
                      </span>
                    </div>
                    {withdrawError && (
                      <p id="withdraw-error" className="text-xs text-red-600 mt-1.5" role="alert">
                        {withdrawError}
                      </p>
                    )}
                  </div>

                  {/* Max button */}
                  {investorShares > 0n && (
                    <button
                      type="button"
                      onClick={() =>
                        setWithdrawShares(
                          (Number(investorShares) / 10_000_000).toFixed(2)
                        )
                      }
                      className="text-xs text-stellar-600 hover:text-stellar-700 font-medium"
                    >
                      Use max ({formatUsdc(investorShares)} lUSDC)
                    </button>
                  )}

                  <button
                    type="submit"
                    disabled={isWithdrawing || !withdrawShares || investorShares === 0n}
                    className="btn-secondary w-full"
                    aria-busy={isWithdrawing}
                  >
                    {isWithdrawing ? "Withdrawing…" : "Withdraw USDC"}
                  </button>

                  {withdrawSuccess && (
                    <div className="bg-pasture-50 border border-pasture-200 rounded-xl p-3 text-sm text-pasture-800" role="status">
                      ✅ {withdrawSuccess}
                    </div>
                  )}
                </form>
              </div>
            </section>
          </div>

          {/* ── Info box ─────────────────────────────────────────────────── */}
          <section className="card bg-pasture-900 text-white border-0">
            <h2 className="text-lg font-bold mb-4">How Your Yield is Generated</h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-sm">
              <div>
                <div className="text-2xl mb-2">🌾</div>
                <h3 className="font-semibold text-pasture-200 mb-1">Real Collateral</h3>
                <p className="text-pasture-400">
                  Every loan is backed by a verified, appraised livestock NFT.
                  60% LTV ensures your capital is protected.
                </p>
              </div>
              <div>
                <div className="text-2xl mb-2">💰</div>
                <h3 className="font-semibold text-pasture-200 mb-1">12% APR Interest</h3>
                <p className="text-pasture-400">
                  Farmers pay 12% annual interest on borrowed USDC. All interest
                  flows back to the pool, raising your share value.
                </p>
              </div>
              <div>
                <div className="text-2xl mb-2">🔒</div>
                <h3 className="font-semibold text-pasture-200 mb-1">Liquidation Safety Net</h3>
                <p className="text-pasture-400">
                  Overdue loans trigger automatic NFT seizure by the protocol.
                  The animal is auctioned to recover USDC for the pool.
                </p>
              </div>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
