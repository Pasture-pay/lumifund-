#!/usr/bin/env bash
# =============================================================================
# deploy.sh — LumiFund Contract Deployment Script
# =============================================================================
# Compiles both Soroban contracts to WASM, optimizes them with wasm-opt,
# deploys them to the Stellar network, and writes the contract IDs to .env
#
# Prerequisites:
#   - Rust + cargo (rustup install stable)
#   - wasm32-unknown-unknown target: rustup target add wasm32-unknown-unknown
#   - Stellar CLI: cargo install --locked stellar-cli --features opt
#   - wasm-opt: cargo install wasm-opt (or brew install binaryen)
#   - A funded Stellar account (see DEPLOYER_SECRET below)
#
# Usage:
#   chmod +x scripts/deploy.sh
#   DEPLOYER_SECRET=S... ./scripts/deploy.sh [testnet|mainnet]
# =============================================================================

set -euo pipefail

# ── Configuration ─────────────────────────────────────────────────────────────

NETWORK="${1:-testnet}"
CONTRACTS_DIR="$(cd "$(dirname "$0")/../contracts" && pwd)"
SCRIPTS_DIR="$(cd "$(dirname "$0")" && pwd)"
ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
ENV_FILE="$ROOT_DIR/.env.local"

# Validate network
if [[ "$NETWORK" != "testnet" && "$NETWORK" != "mainnet" ]]; then
  echo "❌ Invalid network. Use: testnet | mainnet"
  exit 1
fi

if [[ "$NETWORK" == "mainnet" ]]; then
  echo "🚨 WARNING: You are deploying to MAINNET. This is irreversible."
  read -rp "Type 'deploy mainnet' to confirm: " CONFIRM
  if [[ "$CONFIRM" != "deploy mainnet" ]]; then
    echo "Aborted."
    exit 1
  fi
fi

# Check deployer secret
if [[ -z "${DEPLOYER_SECRET:-}" ]]; then
  echo "❌ DEPLOYER_SECRET environment variable is not set."
  echo "   Export your Stellar account secret key:"
  echo "   export DEPLOYER_SECRET=S..."
  exit 1
fi

echo "═══════════════════════════════════════════════════════════"
echo "  🐄 LumiFund — Deploying to Stellar $NETWORK"
echo "═══════════════════════════════════════════════════════════"

# ── Step 1: Add the WASM target ───────────────────────────────────────────────

echo ""
echo "▶ Step 1/5 — Ensuring wasm32-unknown-unknown target…"
rustup target add wasm32-unknown-unknown

# ── Step 2: Build contracts (release profile) ─────────────────────────────────

echo ""
echo "▶ Step 2/5 — Compiling Soroban contracts (release)…"
cd "$CONTRACTS_DIR"

cargo build \
  --target wasm32-unknown-unknown \
  --release \
  --package livestock-nft \
  --package lending-pool

NFT_WASM="$CONTRACTS_DIR/target/wasm32-unknown-unknown/release/livestock_nft.wasm"
POOL_WASM="$CONTRACTS_DIR/target/wasm32-unknown-unknown/release/lending_pool.wasm"

echo "  ✓ livestock_nft.wasm: $(du -sh "$NFT_WASM" | cut -f1)"
echo "  ✓ lending_pool.wasm:  $(du -sh "$POOL_WASM" | cut -f1)"

# ── Step 3: Optimize WASM ─────────────────────────────────────────────────────

echo ""
echo "▶ Step 3/5 — Optimizing WASM with stellar contract optimize…"

stellar contract optimize --wasm "$NFT_WASM"
stellar contract optimize --wasm "$POOL_WASM"

NFT_WASM_OPT="${NFT_WASM%.wasm}.optimized.wasm"
POOL_WASM_OPT="${POOL_WASM%.wasm}.optimized.wasm"

echo "  ✓ livestock_nft.optimized.wasm: $(du -sh "$NFT_WASM_OPT" | cut -f1)"
echo "  ✓ lending_pool.optimized.wasm:  $(du -sh "$POOL_WASM_OPT" | cut -f1)"

# ── Step 4: Deploy contracts ──────────────────────────────────────────────────

echo ""
echo "▶ Step 4/5 — Deploying contracts to Stellar $NETWORK…"

# Configure stellar CLI identity
stellar keys add lumifund-deployer --secret-key <<< "$DEPLOYER_SECRET" || true
DEPLOYER_PUBKEY=$(stellar keys address lumifund-deployer)
echo "  Deployer: $DEPLOYER_PUBKEY"

# Fund account on testnet if needed
if [[ "$NETWORK" == "testnet" ]]; then
  echo "  Funding deployer on testnet (Friendbot)…"
  curl -s "https://friendbot.stellar.org?addr=$DEPLOYER_PUBKEY" > /dev/null && echo "  ✓ Funded" || echo "  (already funded)"
fi

# Deploy livestock_nft
echo "  Deploying livestock_nft…"
NFT_CONTRACT_ID=$(stellar contract deploy \
  --wasm "$NFT_WASM_OPT" \
  --source lumifund-deployer \
  --network "$NETWORK")
echo "  ✓ livestock_nft contract ID: $NFT_CONTRACT_ID"

# Deploy lending_pool
echo "  Deploying lending_pool…"
POOL_CONTRACT_ID=$(stellar contract deploy \
  --wasm "$POOL_WASM_OPT" \
  --source lumifund-deployer \
  --network "$NETWORK")
echo "  ✓ lending_pool contract ID: $POOL_CONTRACT_ID"

# ── Step 5: Initialize contracts ─────────────────────────────────────────────

echo ""
echo "▶ Step 5/5 — Initializing contracts…"

# The oracle keypair for signing mint transactions
ORACLE_PUBKEY=$(stellar keys address lumifund-deployer)  # Use deployer as oracle for local dev

echo "  Initializing livestock_nft…"
stellar contract invoke \
  --id "$NFT_CONTRACT_ID" \
  --source lumifund-deployer \
  --network "$NETWORK" \
  -- initialize \
  --admin "$DEPLOYER_PUBKEY" \
  --oracle_address "$ORACLE_PUBKEY"
echo "  ✓ livestock_nft initialized"

# ── Write .env.local ──────────────────────────────────────────────────────────

echo ""
echo "▶ Writing contract IDs to $ENV_FILE…"

cat > "$ENV_FILE" << EOF
# Auto-generated by deploy.sh on $(date -u +"%Y-%m-%dT%H:%M:%SZ")
# Network: $NETWORK

NEXT_PUBLIC_STELLAR_NETWORK=$NETWORK
NEXT_PUBLIC_SOROBAN_RPC_URL=https://soroban-testnet.stellar.org
NEXT_PUBLIC_LIVESTOCK_NFT_CONTRACT_ID=$NFT_CONTRACT_ID
NEXT_PUBLIC_LENDING_POOL_CONTRACT_ID=$POOL_CONTRACT_ID
NEXT_PUBLIC_ORACLE_URL=http://localhost:3001

# Backend Oracle
STELLAR_NETWORK=$NETWORK
SOROBAN_RPC_URL=https://soroban-testnet.stellar.org
LIVESTOCK_NFT_CONTRACT_ID=$NFT_CONTRACT_ID
LENDING_POOL_CONTRACT_ID=$POOL_CONTRACT_ID
# ORACLE_SECRET_KEY=<set this to your oracle keypair secret>
# USDC_CONTRACT_ID=<USDC SAC contract on testnet>
EOF

echo "  ✓ .env.local written"

echo ""
echo "═══════════════════════════════════════════════════════════"
echo "  ✅ Deployment complete!"
echo ""
echo "  livestock_nft:  $NFT_CONTRACT_ID"
echo "  lending_pool:   $POOL_CONTRACT_ID"
echo ""
echo "  Next steps:"
echo "    1. Run setup_pool.sh to seed the lending pool with USDC"
echo "    2. Start the oracle:  cd backend && npm run dev"
echo "    3. Start the UI:      cd frontend && npm run dev"
echo "═══════════════════════════════════════════════════════════"
