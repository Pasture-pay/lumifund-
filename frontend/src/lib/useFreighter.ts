"use client";

import { useCallback, useEffect, useState } from "react";

// ── Types ─────────────────────────────────────────────────────────────────────

export interface FreighterState {
  /** Connected Stellar public key (G...) or null when disconnected */
  publicKey: string | null;
  /** Network passphrase the user is connected to */
  networkPassphrase: string | null;
  /** Whether the Freighter extension is installed */
  isInstalled: boolean;
  /** Whether a connection is in progress */
  isConnecting: boolean;
  /** Last connection error, if any */
  error: string | null;
}

export interface UseFreighterReturn extends FreighterState {
  connect: () => Promise<void>;
  disconnect: () => void;
  signTransaction: (xdr: string) => Promise<string>;
}

// We use dynamic imports so this module can be server-rendered without errors.
type FreighterApi = typeof import("@stellar/freighter-api");

// ── Hook ──────────────────────────────────────────────────────────────────────

export function useFreighter(): UseFreighterReturn {
  const [state, setState] = useState<FreighterState>({
    publicKey: null,
    networkPassphrase: null,
    isInstalled: false,
    isConnecting: false,
    error: null,
  });

  const [api, setApi] = useState<FreighterApi | null>(null);

  // Lazily import freighter API only in the browser
  useEffect(() => {
    let cancelled = false;
    import("@stellar/freighter-api")
      .then((mod) => {
        if (!cancelled) setApi(mod);
      })
      .catch(() => {
        if (!cancelled)
          setState((prev) => ({
            ...prev,
            error: "Failed to load Freighter API",
          }));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Check install status and restore session when API is ready
  useEffect(() => {
    if (!api) return;
    let cancelled = false;

    const checkStatus = async () => {
      try {
        const installed = await api.isConnected();
        if (cancelled) return;

        if (!installed.isConnected) {
          setState((prev) => ({ ...prev, isInstalled: false }));
          return;
        }

        setState((prev) => ({ ...prev, isInstalled: true }));

        // Try to restore session without prompting
        const allowed = await api.isAllowed();
        if (!allowed.isAllowed || cancelled) return;

        const address = await api.getAddress();
        const network = await api.getNetwork();
        if (cancelled) return;

        setState((prev) => ({
          ...prev,
          publicKey: address.address ?? null,
          networkPassphrase: network.networkPassphrase ?? null,
        }));
      } catch {
        // Silent — user simply isn't connected
      }
    };

    checkStatus();
    return () => {
      cancelled = true;
    };
  }, [api]);

  const connect = useCallback(async () => {
    if (!api) {
      setState((prev) => ({
        ...prev,
        error: "Freighter extension not loaded. Please install it.",
      }));
      return;
    }

    setState((prev) => ({ ...prev, isConnecting: true, error: null }));

    try {
      const result = await api.requestAccess();
      if (result.error) {
        throw new Error(result.error);
      }

      const address = await api.getAddress();
      const network = await api.getNetwork();

      setState((prev) => ({
        ...prev,
        publicKey: address.address ?? null,
        networkPassphrase: network.networkPassphrase ?? null,
        isConnecting: false,
        error: null,
      }));
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "Connection rejected";
      setState((prev) => ({
        ...prev,
        isConnecting: false,
        error: message,
      }));
    }
  }, [api]);

  const disconnect = useCallback(() => {
    setState((prev) => ({
      ...prev,
      publicKey: null,
      networkPassphrase: null,
      error: null,
    }));
  }, []);

  const signTransaction = useCallback(
    async (xdr: string): Promise<string> => {
      if (!api) throw new Error("Freighter API not loaded");
      if (!state.publicKey) throw new Error("Wallet not connected");

      const result = await api.signTransaction(xdr, {
        networkPassphrase: state.networkPassphrase ?? undefined,
        address: state.publicKey,
      });

      if (result.error) throw new Error(result.error);
      return result.signedTxXdr;
    },
    [api, state.publicKey, state.networkPassphrase]
  );

  return {
    ...state,
    connect,
    disconnect,
    signTransaction,
  };
}
