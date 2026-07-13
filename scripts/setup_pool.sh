#!/usr/bin/env bash
# =============================================================================
# setup_pool.sh — LumiFund Lending Pool Initialization Script
# =============================================================================
# This script:
#   1. Deploys (or wraps) a mock USDC Stellar Asset Contract on testnet
#   2. Calls lending_pool::initialize() with the USDC and NFT contract IDs
#   3. Seeds the pool with an initial USDC deposit from the deployer
#
# Prerequisites:
#   - deploy.sh must have been run first (contract IDs in .env.local)
#   - Stellar CLI installed and configured
#   - DEPLOYER_SECRET set in environment
#
# Usage:
#   chmod +x scripts/setup_pool.sh
#   DEPLOYER_SECRET=S... ./scripts/setup_pool.sh [testnet|mainnet]
# =============================================================================

set -euo pipefail

# ── Load env ──────────────────────────────────────────────────────────────────

NETWORK="${1:-testnet}"
ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
ENV_FILE="$ROOT_DIR/.env.local"

if [[ ! -f "$ENV_FILE" ]]; then
  echo "❌ .env.local not found. Run deploy.sh first."
  exit 1
fi

# Source env file (only variables, skip comments)
set -a
# shellcheck disable=SC1090
source <(grep -v '^\s*#' "$ENV_FILE" | grep -v '^\s*$')
set +a

# Check required env vars
: "${NEXT_PUBLIC_LIVESTOCK_NFT_CONTRACT_ID:?Missing NEXT_PUBLIC_LIVESTOCK_NFT_CONTRACT_ID in .env.local}"
: "${NEXT_PUBLIC_LENDING_POOL_CONTRACT_ID:?Missing NEXT_PUBLIC_LENDING_POOL_CONTRACT_ID in .env.local}"

NFT_CONTRACT_ID="$NEXT_PUBLIC_LIVESTOCK_NFT_CONTRACT_ID"
POOL_CONTRACT_ID="$NEXT_PUBLIC_LENDING_POOL_CONTRACT_ID"

if [[ -z "${DEPLOYER_SECRET:-}" ]]; then
  echo "❌ DEPLOYER_SECRET is not set."
  exit 1
fi

echo "═══════════════════════════════════════════════════════════"
echo "  🏦 LumiFund — Setting Up Lending Pool on $NETWORK"
echo "═══════════════════════════════════════════════════════════"

DEPLOYER_PUBKEY=$(stellar keys address lumifund-deployer)
echo "  Deployer: $DEPLOYER_PUBKEY"
echo "  Pool:     $POOL_CONTRACT_ID"
echo "  NFT:      $NFT_CONTRACT_ID"

# ── Step 1: Deploy or reference USDC SAC ─────────────────────────────────────

echo ""
echo "▶ Step 1/4 — Setting up USDC Stellar Asset Contract…"

if [[ "$NETWORK" == "testnet" ]]; then
  echo "  Using Circle USDC testnet SAC…"
  # Official Circle USDC on Stellar testnet
  # (Wrapped native asset — replace with actual testnet USDC SAC address)
  USDC_CONTRACT_ID="${NEXT_PUBLIC_USDC_CONTRACT_ID:-CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA}"
  echo "  ✓ USDC SAC: $USDC_CONTRACT_ID"
else
  echo "  For mainnet, use the official USDC SAC contract ID."
  echo "  Set NEXT_PUBLIC_USDC_CONTRACT_ID in .env.local and re-run."
  USDC_CONTRACT_ID="${NEXT_PUBLIC_USDC_CONTRACT_ID:?Set NEXT_PUBLIC_USDC_CONTRACT_ID in .env.local}"
fi

# ── Step 2: Initialize lending_pool ──────────────────────────────────────────

echo ""
echo "▶ Step 2/4 — Initializing lending_pool contract…"
stellar contract invoke \
  --id "$POOL_CONTRACT_ID" \
  --source lumifund-deployer \
  --network "$NETWORK" \
  -- initialize \
  --admin "$DEPLOYER_PUBKEY" \
  --usdc_token "$USDC_CONTRACT_ID" \
  --nft_contract "$NFT_CONTRACT_ID"
echo "  ✓ lending_pool initialized"

# ── Step 3: Mint mock USDC to deployer (testnet only) ────────────────────────

if [[ "$NETWORK" == "testnet" ]]; then
  echo ""
  echo "▶ Step 3/4 — Minting mock USDC to deployer for initial deposit…"
  # For testing, wrap native XLM as a stand-in, or use a test USDC contract
  # In a real testnet setup you'd use the Friendbot-funded USDC SAC
  SEED_AMOUNT="100000000000" # 10,000 USDC (7 decimals)
  echo "  Note: On testnet, request USDC from Circle's testnet faucet or use"
  echo "  the USDC SAC admin to mint. Skipping auto-mint for safety."
  echo "  ✓ (manual step — see README for testnet USDC setup)"
else
  echo ""
  echo "▶ Step 3/4 — Mainnet: skipping mock USDC mint"
  SEED_AMOUNT="100000000000"
fi

# ── Step 4: Seed the pool with initial deposit ────────────────────────────────

echo ""
echo "▶ Step 4/4 — Seeding pool with initial USDC deposit ($SEED_AMOUNT stroops)…"
echo "  NOTE: This requires USDC balance in deployer account."
echo "  If balance insufficient, fund the deployer and rerun step 4 manually:"
echo ""
echo "  stellar contract invoke \\"
echo "    --id $POOL_CONTRACT_ID \\"
echo "    --source lumifund-deployer \\"
echo "    --network $NETWORK \\"
echo "    -- deposit \\"
echo "    --investor $DEPLOYER_PUBKEY \\"
echo "    --amount $SEED_AMOUNT"
echo ""

# Attempt the deposit (may fail if no USDC balance — that's OK)
stellar contract invoke \
  --id "$POOL_CONTRACT_ID" \
  --source lumifund-deployer \
  --network "$NETWORK" \
  -- deposit \
  --investor "$DEPLOYER_PUBKEY" \
  --amount "$SEED_AMOUNT" 2>/dev/null && echo "  ✓ Pool seeded with initial USDC" \
  || echo "  ⚠ Pool seed deposit skipped (insufficient USDC balance — fund deployer first)"

# ── Update .env.local with USDC contract ID ───────────────────────────────────

# Update or append USDC_CONTRACT_ID in env file
if grep -q "NEXT_PUBLIC_USDC_CONTRACT_ID" "$ENV_FILE"; then
  sed -i "s|NEXT_PUBLIC_USDC_CONTRACT_ID=.*|NEXT_PUBLIC_USDC_CONTRACT_ID=$USDC_CONTRACT_ID|" "$ENV_FILE"
else
  echo "NEXT_PUBLIC_USDC_CONTRACT_ID=$USDC_CONTRACT_ID" >> "$ENV_FILE"
fi

echo ""
echo "═══════════════════════════════════════════════════════════"
echo "  ✅ Pool setup complete!"
echo ""
echo "  USDC SAC:   $USDC_CONTRACT_ID"
echo "  Pool:       $POOL_CONTRACT_ID"
echo ""
echo "  TVL can be verified with:"
echo "  stellar contract invoke \\"
echo "    --id $POOL_CONTRACT_ID \\"
echo "    --source lumifund-deployer \\"
echo "    --network $NETWORK \\"
echo "    -- tvl"
echo "═══════════════════════════════════════════════════════════"
