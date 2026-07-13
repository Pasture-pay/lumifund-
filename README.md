# 🐄 LumiFund (PasturePay)

> **Tokenize cattle. Unlock liquidity. Global DeFi for rural farmers.**

LumiFund is a decentralized, Real-World Asset (RWA) micro-lending protocol built on the **Stellar network** using **Soroban smart contracts**. It bridges the gap between physical livestock wealth and global DeFi liquidity — enabling rural farmers in emerging markets to use their cattle as on-chain collateral to borrow USDC instantly, while offering crypto-native investors a high-yield, asset-backed lending opportunity.

---

## Table of Contents

- [Why LumiFund](#why-lumifund)
- [Architecture Overview](#architecture-overview)
- [Physical-to-Digital Tokenization Flow](#physical-to-digital-tokenization-flow)
- [Smart Contracts](#smart-contracts)
- [Frontend](#frontend)
- [Backend Oracle Service](#backend-oracle-service)
- [Project Structure](#project-structure)
- [Local Development](#local-development)
- [Deployment](#deployment)
- [Environment Variables](#environment-variables)
- [Protocol Economics](#protocol-economics)
- [Security Considerations](#security-considerations)
- [Roadmap](#roadmap)

---

## Why LumiFund

**1.4 billion people worldwide are unbanked.** The majority are rural farmers in the Global South — people whose greatest asset, their livestock, is completely invisible to the traditional financial system. A cattle farmer in rural Kenya or Brazil may own $10,000 worth of animals yet have zero access to credit.

LumiFund solves this by:

- **Tokenizing livestock** as Non-Fungible Tokens (NFTs) on Stellar — giving physical assets a digital, programmable identity.
- **Enabling instant borrowing** against those NFTs at a 60% Loan-to-Value (LTV) ratio, settled in USDC.
- **Providing DeFi investors** a real-yield opportunity backed by real, appraised, and insured assets — not algorithmic promises.

This perfectly aligns with **Stellar's mission**: financial inclusion for the unbanked, powered by a fast, low-cost, energy-efficient blockchain.

---

## Architecture Overview

```
┌─────────────────────────────────────────────────────────────────────┐
│                         LUMIFUND PROTOCOL                           │
│                                                                     │
│  ┌──────────────┐    ┌──────────────────┐    ┌──────────────────┐  │
│  │   FARMER     │    │  ORACLE SERVICE  │    │   INVESTOR       │  │
│  │              │    │  (Node.js/TS)    │    │                  │  │
│  │ Freighter    │    │                  │    │ Freighter        │  │
│  │ Wallet       │    │ vet_service.ts   │    │ Wallet           │  │
│  └──────┬───────┘    └───────┬──────────┘    └────────┬─────────┘  │
│         │                   │                         │             │
│         │ Submit animal      │ Sign & call mint()      │ deposit()   │
│         │ metadata           │                         │             │
│         ▼                   ▼                         ▼             │
│  ┌──────────────────────────────────────────────────────────────┐   │
│  │                    STELLAR NETWORK (Testnet/Mainnet)          │   │
│  │                                                               │   │
│  │  ┌─────────────────────────┐   ┌──────────────────────────┐  │   │
│  │  │   livestock_nft         │   │      lending_pool        │  │   │
│  │  │   Soroban Contract      │   │      Soroban Contract    │  │   │
│  │  │                         │   │                          │  │   │
│  │  │  • initialize()         │   │  • initialize()          │  │   │
│  │  │  • mint()   ◄──oracle   │   │  • deposit()  ◄─investor │  │   │
│  │  │  • transfer()           │   │  • borrow()   ◄─farmer   │  │   │
│  │  │  • owner_of()           │   │  • repay()    ◄─farmer   │  │   │
│  │  │  • get_metadata()       │   │  • liquidate() ◄─anyone  │  │   │
│  │  │  • tokens_of()          │   │  • withdraw() ◄─investor │  │   │
│  │  └─────────────┬───────────┘   └──────────────────────────┘  │   │
│  │                │ collateral transfer                           │   │
│  │                └──────────────────►lending_pool               │   │
│  │                                                               │   │
│  │  ┌──────────────────────────┐                                 │   │
│  │  │   USDC (Stellar SAC)     │ ◄──────────────────────────────►│   │
│  │  └──────────────────────────┘                                 │   │
│  └───────────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────────┘
```

### Component Responsibilities

| Component | Technology | Role |
|-----------|------------|------|
| `livestock_nft` | Rust / Soroban | On-chain NFT registry for cattle. Stores breed, weight, appraised value, RFID tag, health status. |
| `lending_pool` | Rust / Soroban | Core DeFi pool. Accepts USDC deposits, manages NFT-collateralized loans, calculates interest, triggers liquidation. |
| Frontend | Next.js 15 + Tailwind | Farmer and investor dashboards. Connects via Freighter wallet. Builds and signs Soroban transactions. |
| Oracle Service | Node.js + Express | Bridges physical vet/insurance verification to the blockchain. Holds the oracle keypair that is the only entity authorized to call `livestock_nft::mint()`. |

---

## Physical-to-Digital Tokenization Flow

```
  PHYSICAL WORLD                          DIGITAL WORLD
  ─────────────                           ─────────────

  1. Farmer registers cattle              2. Oracle API receives request
     ┌─────────────────────┐                ┌───────────────────────────┐
     │ • Breed: Angus       │  POST          │ POST /api/verify-cattle   │
     │ • Weight: 450 kg     │ ─────────────► │                           │
     │ • RFID: TX-2025-001  │                │ Validates:                │
     │ • Vet photos         │                │  • RFID uniqueness        │
     └─────────────────────┘                │  • Weight range (50-1500) │
                                            │  • Breed whitelist        │
                                            └──────────┬────────────────┘
                                                       │
                                            3. Appraised value computed
                                               (breed × weight × market price)
                                               e.g. 450kg Angus = $1,575 USDC
                                                       │
                                            4. Oracle signs Soroban TX
                                               livestock_nft::mint(
                                                 farmer = G...,
                                                 metadata = {
                                                   breed: "Angus",
                                                   weight_kg: 450,
                                                   appraised_value_usdc: 15750000000,
                                                   rfid_tag: "TX-2025-001",
                                                   health_status: Healthy,
                                                   minted_at: 1700000000
                                                 }
                                               )
                                                       │
                                            5. NFT minted to farmer wallet
                                               ┌──────────────────────────┐
                                               │ Token ID: #42            │
                                               │ Owner: G... (farmer)     │
                                               │ Appraised: $1,575 USDC   │
                                               │ Max Borrow: $945 USDC    │
                                               └──────────────────────────┘

  6. Farmer borrows USDC                  7. On-chain: NFT locked as collateral
     ┌─────────────────────┐                ┌───────────────────────────┐
     │ Calls borrow() with │                │ lending_pool::borrow(     │
     │ token_id = 42        │ ─────────────► │   farmer = G...,          │
     │ amount = 900 USDC    │                │   token_id = 42,          │
     └─────────────────────┘                │   amount = 9000000000     │
                                            │ )                         │
                                            │                           │
                                            │ Checks:                   │
                                            │  900 ≤ 1575 × 60% = 945 ✓│
                                            │                           │
                                            │ Effects:                  │
                                            │  NFT → pool ownership     │
                                            │  USDC → farmer wallet     │
                                            │  Loan record created      │
                                            └───────────────────────────┘

  8. Farmer repays (within 180 days)      9. NFT returned, interest → investors
     ┌─────────────────────┐                ┌───────────────────────────┐
     │ Sends 900 USDC +    │                │ lending_pool::repay(      │
     │ 12% APR interest    │ ─────────────► │   farmer = G...,          │
     │ = ~954 USDC (60d)   │                │   token_id = 42           │
     └─────────────────────┘                │ )                         │
                                            │                           │
                                            │ Effects:                  │
                                            │  USDC repaid → pool TVL ↑ │
                                            │  NFT → farmer wallet      │
                                            │  Loan record deleted      │
                                            │  Investor share price ↑   │
                                            └───────────────────────────┘

  10. Liquidation (if overdue)
      ┌─────────────────────────────────────────────────────┐
      │ After 180 days, anyone calls:                       │
      │   lending_pool::liquidate(token_id = 42)            │
      │                                                     │
      │ NFT seized → protocol treasury (admin wallet)       │
      │ Animal auctioned off-chain → USDC recovered         │
      │ Investors protected by 60% LTV safety margin        │
      └─────────────────────────────────────────────────────┘
```

---

## Smart Contracts

### `livestock_nft` Contract

Located in `contracts/livestock_nft/`.

#### Storage Layout

| Key Type | Storage | Description |
|----------|---------|-------------|
| `Admin` | Instance | Protocol admin address |
| `Oracle` | Instance | Trusted oracle address (only one that can mint) |
| `Counter` | Instance | Auto-incrementing token ID counter |
| `Metadata(token_id)` | Persistent | Full `AnimalMetadata` struct |
| `Owner(token_id)` | Persistent | Current owner address |
| `OwnedTokens(address)` | Persistent | Vec of token IDs for each owner |

#### Key Functions

```rust
// One-time initialization
fn initialize(env: Env, admin: Address, oracle_address: Address)

// Mint a new NFT — oracle-only
fn mint(env: Env, farmer: Address, metadata: AnimalMetadata) -> u64

// Transfer NFT ownership
fn transfer(env: Env, from: Address, to: Address, token_id: u64)

// Read-only queries
fn owner_of(env: Env, token_id: u64) -> Address
fn get_metadata(env: Env, token_id: u64) -> AnimalMetadata
fn tokens_of(env: Env, owner: Address) -> Vec<u64>
fn total_supply(env: Env) -> u64
```

#### `AnimalMetadata` Struct

```rust
pub struct AnimalMetadata {
    pub breed: String,                    // "Angus", "Hereford", etc.
    pub weight_kg: u32,                   // Weight in kilograms
    pub appraised_value_usdc: i128,       // USD value × 10^7 (USDC stroops)
    pub rfid_tag: String,                 // Physical RFID identifier
    pub health_status: HealthStatus,      // Healthy | UnderObservation | Quarantined
    pub minted_at: u64,                   // Unix timestamp
}
```

---

### `lending_pool` Contract

Located in `contracts/lending_pool/`.

#### Storage Layout

| Key Type | Storage | Description |
|----------|---------|-------------|
| `Admin` | Instance | Protocol admin |
| `UsdcToken` | Instance | USDC SAC contract address |
| `NftContract` | Instance | `livestock_nft` contract address |
| `TotalDeposits` | Instance | Current TVL in USDC (7 decimals) |
| `TotalShares` | Instance | Outstanding lUSDC shares |
| `Paused` | Instance | Emergency pause flag |
| `Shares(address)` | Persistent | Investor's lUSDC share balance |
| `Loan(token_id)` | Persistent | Active `Loan` struct for each collateral NFT |

#### Key Functions

```rust
// Initialize pool
fn initialize(env: Env, admin: Address, usdc_token: Address, nft_contract: Address)

// Investor: deposit USDC, receive lUSDC shares
fn deposit(env: Env, investor: Address, amount: i128) -> i128

// Investor: redeem lUSDC shares for USDC + yield
fn withdraw(env: Env, investor: Address, shares: i128) -> i128

// Farmer: lock NFT, borrow USDC (max 60% of appraised value)
fn borrow(env: Env, farmer: Address, token_id: u64, amount: i128)

// Farmer: repay principal + interest, retrieve NFT
fn repay(env: Env, farmer: Address, token_id: u64)

// Public: seize overdue NFT collateral (after 180 days)
fn liquidate(env: Env, token_id: u64)

// Admin: emergency pause
fn set_paused(env: Env, paused: bool)

// Read-only
fn tvl(env: Env) -> i128
fn shares_of(env: Env, investor: Address) -> i128
fn share_price(env: Env) -> i128
fn get_loan(env: Env, token_id: u64) -> Loan
```

#### Math (`math.rs`)

All calculations use safe, checked arithmetic:

```
Collateral Factor:   60% (6000 bps)
Max Borrow:          appraised_value × 60%
Annual Interest:     12% APR (1200 bps)
Interest Formula:    principal × 1200 × elapsed_seconds / (10000 × 31536000)
Repayment:           principal + interest
Share Price:         total_deposits × SCALAR / total_shares
```

---

## Frontend

Next.js 15 App Router application in `frontend/`.

### Pages

| Route | Description |
|-------|-------------|
| `/` | Landing page — protocol overview, how-it-works, stats |
| `/farmer` | Farmer dashboard: submit animals for tokenization, view NFTs, borrow USDC |
| `/investor` | Investor dashboard: deposit USDC, view TVL, APY, earned yield |

### Key Components

| Component | File | Description |
|-----------|------|-------------|
| `WalletButton` | `components/WalletButton.tsx` | Freighter wallet connect/disconnect with install detection |
| `AnimalCard` | `components/AnimalCard.tsx` | Displays NFT metadata, health badge, borrow/repay actions |
| `BorrowModal` | `components/BorrowModal.tsx` | Amount input with LTV validation, loan summary, interest estimates |

### Lib

| File | Description |
|------|-------------|
| `lib/useFreighter.ts` | React hook wrapping Freighter API with connection state |
| `lib/contract.ts` | Soroban RPC bindings — builds, simulates, and submits transactions |

### Design System

Earthy tones mixed with modern Web3 UI:
- **Greens** (`pasture-*`): primary actions, healthy badges, CTAs
- **Browns** (`earth-*`): backgrounds, borders, secondary text
- **Stellar blue** (`stellar-*`): wallet/blockchain-specific elements

---

## Backend Oracle Service

Express.js REST API in `backend/`.

### Endpoints

```
POST /api/verify-cattle    Submit animal for vet verification + NFT minting
GET  /api/status/:id       Poll verification status by record ID
GET  /api/records/:pk      List all submissions by farmer public key
GET  /healthz              Health check
```

### `POST /api/verify-cattle`

**Request body:**
```json
{
  "farmerPublicKey": "G...",
  "breed": "Angus",
  "weightKg": 450,
  "rfidTag": "RFID-TX-2025-001"
}
```

**Response (202 Accepted):**
```json
{
  "success": true,
  "recordId": "rec_1700000000_1",
  "message": "Verification started. Poll /api/status/:id for updates."
}
```

**GET /api/status/:id response:**
```json
{
  "id": "rec_1700000000_1",
  "status": "minted",
  "breed": "Angus",
  "weightKg": 450,
  "appraisedValueUsdc": "15750000000",
  "tokenId": "42",
  "mintTxHash": "a1b2c3...",
  "submittedAt": "2025-01-01T00:00:00.000Z"
}
```

### Breed Pricing (Simulated Appraiser)

| Breed | USD/kg |
|-------|--------|
| Angus | $3.50 |
| Hereford | $3.20 |
| Charolais | $3.30 |
| Simmental | $3.00 |
| Brahman | $2.80 |
| Shorthorn | $2.90 |
| Holstein | $2.50 |

---

## Project Structure

```
lumifund/
├── contracts/
│   ├── Cargo.toml                        # Workspace root
│   ├── livestock_nft/
│   │   ├── Cargo.toml
│   │   └── src/
│   │       ├── lib.rs                    # NFT contract implementation
│   │       ├── metadata.rs               # AnimalMetadata, HealthStatus structs
│   │       └── test.rs                   # Unit tests
│   └── lending_pool/
│       ├── Cargo.toml
│       └── src/
│           ├── lib.rs                    # DeFi pool: deposit, borrow, repay, liquidate
│           ├── math.rs                   # Interest rate & collateral math (+ unit tests)
│           └── test.rs                   # Integration tests
├── frontend/
│   ├── package.json
│   ├── next.config.ts
│   ├── tailwind.config.ts
│   ├── tsconfig.json
│   └── src/
│       ├── app/
│       │   ├── globals.css
│       │   ├── layout.tsx
│       │   ├── page.tsx                  # Landing page
│       │   ├── farmer/page.tsx           # Farmer portal
│       │   └── investor/page.tsx         # Investor portal
│       ├── components/
│       │   ├── AnimalCard.tsx
│       │   ├── BorrowModal.tsx
│       │   └── WalletButton.tsx
│       └── lib/
│           ├── contract.ts               # Soroban RPC bindings
│           └── useFreighter.ts           # Freighter wallet hook
├── backend/
│   ├── package.json
│   ├── tsconfig.json
│   └── src/
│       ├── main.ts                       # Express server
│       ├── db.ts                         # In-memory record store
│       └── oracle/
│           └── vet_service.ts            # Verification + NFT minting
├── scripts/
│   ├── deploy.sh                         # Compile + deploy contracts
│   └── setup_pool.sh                     # Initialize + seed lending pool
└── README.md
```

---

## Local Development

### Prerequisites

```bash
# Rust + WASM target
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
rustup target add wasm32-unknown-unknown

# Stellar CLI
cargo install --locked stellar-cli --features opt

# Node.js 20+
node --version  # must be >= 20

# (Optional) wasm-opt for smaller contract size
cargo install wasm-opt
```

### 1. Clone and install dependencies

```bash
git clone https://github.com/your-org/lumifund.git
cd lumifund

# Frontend
cd frontend && npm install && cd ..

# Backend
cd backend && npm install && cd ..
```

### 2. Build and test smart contracts

```bash
cd contracts

# Run all tests
cargo test

# Build WASM binaries
cargo build --target wasm32-unknown-unknown --release
```

### 3. Deploy to Stellar Testnet

```bash
# Generate a test keypair and fund it via Friendbot
stellar keys generate lumifund-test
stellar keys address lumifund-test  # note this G... address
curl "https://friendbot.stellar.org?addr=$(stellar keys address lumifund-test)"

# Deploy
export DEPLOYER_SECRET=$(stellar keys secret lumifund-test)
./scripts/deploy.sh testnet

# Initialize the lending pool
./scripts/setup_pool.sh testnet
```

### 4. Start the Oracle backend

```bash
cd backend
cp ../.env.local .env   # copy contract IDs
# Edit .env and set ORACLE_SECRET_KEY to your oracle keypair
npm run dev
# → Listening on http://localhost:3001
```

### 5. Start the Frontend

```bash
cd frontend
# .env.local is already populated by deploy.sh
npm run dev
# → http://localhost:3000
```

### 6. Connect Freighter

1. Install the [Freighter browser extension](https://freighter.app)
2. Create a wallet and switch to **Testnet**
3. Fund it via [Stellar Testnet Friendbot](https://laboratory.stellar.org/#account-creator)
4. Open `http://localhost:3000` → Connect Wallet

---

## Deployment

### Testnet

```bash
export DEPLOYER_SECRET=S...
./scripts/deploy.sh testnet
./scripts/setup_pool.sh testnet
```

### Mainnet

```bash
export DEPLOYER_SECRET=S...
./scripts/deploy.sh mainnet  # Will prompt for confirmation
./scripts/setup_pool.sh mainnet
```

---

## Environment Variables

### Frontend (`frontend/.env.local`)

| Variable | Description | Example |
|----------|-------------|---------|
| `NEXT_PUBLIC_STELLAR_NETWORK` | Network name | `testnet` |
| `NEXT_PUBLIC_SOROBAN_RPC_URL` | Soroban RPC endpoint | `https://soroban-testnet.stellar.org` |
| `NEXT_PUBLIC_LIVESTOCK_NFT_CONTRACT_ID` | livestock_nft contract ID | `C...` |
| `NEXT_PUBLIC_LENDING_POOL_CONTRACT_ID` | lending_pool contract ID | `C...` |
| `NEXT_PUBLIC_USDC_CONTRACT_ID` | USDC SAC contract ID | `C...` |
| `NEXT_PUBLIC_ORACLE_URL` | Oracle backend URL | `http://localhost:3001` |

### Backend (`backend/.env`)

| Variable | Description | Required |
|----------|-------------|----------|
| `PORT` | Server port | No (default: 3001) |
| `STELLAR_NETWORK` | `testnet` or `mainnet` | Yes |
| `SOROBAN_RPC_URL` | Soroban RPC URL | Yes |
| `LIVESTOCK_NFT_CONTRACT_ID` | livestock_nft contract ID | Yes |
| `ORACLE_SECRET_KEY` | Oracle keypair secret (`S...`) | Yes |
| `FRONTEND_URL` | Allowed CORS origin | No (default: localhost:3000) |

> **Security**: Never commit `ORACLE_SECRET_KEY` to version control. Use secrets management (e.g. AWS Secrets Manager, Doppler) in production.

---

## Protocol Economics

### For Farmers

| Parameter | Value |
|-----------|-------|
| Loan-to-Value (LTV) | 60% of appraised value |
| Annual Interest Rate | 12% APR (simple interest) |
| Maximum Loan Duration | 180 days |
| Example: 450kg Angus @ $3.50/kg | Appraised: $1,575 → Max borrow: $945 |
| Repayment after 60 days | $945 + ~$18.70 interest = $963.70 |

### For Investors

| Parameter | Value |
|-----------|-------|
| Target APY | 12% |
| Yield Source | Farmer loan interest payments |
| Receipt Token | lUSDC (yield-bearing, redeemable for USDC + yield) |
| Collateral Protection | 60% LTV + liquidation safety net |

### Share Price Mechanics

Investor yield is captured through a rising share price:

```
Initial:     TVL = $10,000   Shares = 10,000 lUSDC   Price = $1.00
After 1yr:   TVL = $11,200   Shares = 10,000 lUSDC   Price = $1.12
Redeeming 1,000 lUSDC yields $1,120 (12% APY earned)
```

---

## Security Considerations

### Smart Contracts

- **`#![no_std]`** — no standard library, minimal attack surface
- **Checked math** — all interest/ratio calculations use `checked_mul`, `checked_add`, `checked_div` — no overflow possible
- **Oracle-gated minting** — only the trusted oracle address can call `mint()`. The oracle keypair is server-side and never exposed to end users.
- **Auth required** — every state-changing function requires `require_auth()` from the relevant party (farmer, investor, oracle, admin)
- **Emergency pause** — admin can halt all deposits and borrows via `set_paused()`
- **Persistent TTL bumping** — all persistent storage entries have their TTL extended on every write to prevent accidental expiry

### Backend

- **Input validation** — all API inputs validated with Zod schemas (type-safe, no `any`)
- **Rate limiting** — 50 req/15min per IP on all `/api` routes
- **Helmet** — security headers (CSP, HSTS, X-Frame-Options)
- **CORS whitelist** — only allows requests from the configured frontend origin
- **RFID deduplication** — prevents the same animal being minted twice

### Known Limitations (Testnet Build)

- The oracle service uses a **dev keypair** if `ORACLE_SECRET_KEY` is not set. Always set this in production.
- The in-memory database (`db.ts`) does not persist across restarts. Replace with PostgreSQL for production.
- Livestock appraisal is **simulated** by a price formula. Production requires integration with a licensed insurer API.
- The cross-contract call from `lending_pool` to `livestock_nft` requires the NFT WASM to be compiled and available at build time.

---

## Roadmap

### Phase 1 — Testnet (Current)
- [x] `livestock_nft` Soroban contract
- [x] `lending_pool` Soroban contract with deposit/borrow/repay/liquidate
- [x] Oracle backend with simulated vet verification
- [x] Next.js frontend with Freighter integration
- [x] Testnet deployment scripts

### Phase 2 — Mainnet Preparation
- [ ] Integration with licensed livestock insurer API (e.g. AXA Agri)
- [ ] Multi-signature oracle (3-of-5 threshold for mint approval)
- [ ] NFT photo/document hash stored on IPFS, pinned in metadata
- [ ] Governance token for protocol parameter changes (LTV, APR)
- [ ] Liquidation auction contract (Dutch auction for seized NFTs)

### Phase 3 — Scale
- [ ] Mobile-first farmer interface (low-bandwidth optimized)
- [ ] SMS/USSD interface for feature phone users
- [ ] Multi-currency support (KES, BRL, NGN via Stellar DEX)
- [ ] Off-chain insurance policy binding per NFT
- [ ] Analytics dashboard for protocol health

---

## Built With

| Layer | Technology |
|-------|------------|
| Blockchain | [Stellar](https://stellar.org) |
| Smart Contracts | [Soroban](https://soroban.stellar.org) (Rust) |
| Frontend | [Next.js 15](https://nextjs.org) + [Tailwind CSS](https://tailwindcss.com) |
| Wallet | [Freighter](https://freighter.app) via `@stellar/freighter-api` |
| Stellar SDK | `@stellar/stellar-sdk` v12 |
| Backend | Node.js + Express + TypeScript |
| Validation | [Zod](https://zod.dev) |
| Settlement Token | [USDC on Stellar](https://www.circle.com/en/usdc-multichain-support/stellar) |

---

## License

MIT © 2025 LumiFund / PasturePay

---

> *"The cattle on a thousand hills are wealth waiting to be unlocked."*
> LumiFund puts that wealth on-chain — for the farmers who need it most.
