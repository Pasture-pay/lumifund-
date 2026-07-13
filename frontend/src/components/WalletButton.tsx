"use client";

import { useFreighter } from "@/lib/useFreighter";

// ── Helpers ───────────────────────────────────────────────────────────────────

function shortenAddress(address: string): string {
  if (address.length <= 12) return address;
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}

// ── Component ─────────────────────────────────────────────────────────────────

interface WalletButtonProps {
  /** Additional CSS classes */
  className?: string;
}

export default function WalletButton({ className = "" }: WalletButtonProps) {
  const { publicKey, isInstalled, isConnecting, error, connect, disconnect } =
    useFreighter();

  // Extension not detected
  if (!isInstalled) {
    return (
      <a
        href="https://freighter.app"
        target="_blank"
        rel="noopener noreferrer"
        className={`btn-stellar ${className}`}
        aria-label="Install Freighter wallet extension (opens in new tab)"
      >
        <span aria-hidden="true">🔐</span>
        Install Freighter
      </a>
    );
  }

  // Connected — show address + disconnect
  if (publicKey) {
    return (
      <div className={`flex items-center gap-2 ${className}`}>
        <div className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-pasture-50 border border-pasture-200">
          <span
            className="inline-block w-2 h-2 rounded-full bg-pasture-500"
            aria-hidden="true"
          />
          <span className="text-sm font-mono text-pasture-800 select-all">
            {shortenAddress(publicKey)}
          </span>
        </div>
        <button
          onClick={disconnect}
          className="p-2.5 rounded-xl border border-earth-200 text-earth-500 hover:text-red-600 hover:border-red-300 transition-colors"
          aria-label="Disconnect wallet"
          title="Disconnect"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
            <polyline points="16 17 21 12 16 7" />
            <line x1="21" y1="12" x2="9" y2="12" />
          </svg>
        </button>
        {error && (
          <span className="text-xs text-red-600 ml-1" role="alert">
            {error}
          </span>
        )}
      </div>
    );
  }

  // Not connected
  return (
    <div className={`flex flex-col items-start gap-1 ${className}`}>
      <button
        onClick={connect}
        disabled={isConnecting}
        className="btn-stellar"
        aria-label={isConnecting ? "Connecting to Freighter…" : "Connect Freighter wallet"}
        aria-busy={isConnecting}
      >
        {isConnecting ? (
          <>
            <svg
              className="animate-spin w-4 h-4"
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <circle
                className="opacity-25"
                cx="12"
                cy="12"
                r="10"
                stroke="currentColor"
                strokeWidth="4"
              />
              <path
                className="opacity-75"
                fill="currentColor"
                d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
              />
            </svg>
            Connecting…
          </>
        ) : (
          <>
            <span aria-hidden="true">🔐</span>
            Connect Wallet
          </>
        )}
      </button>
      {error && (
        <span className="text-xs text-red-600" role="alert">
          {error}
        </span>
      )}
    </div>
  );
}
