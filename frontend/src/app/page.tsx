import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "LumiFund — Tokenize Cattle. Unlock Liquidity.",
  description:
    "A decentralized RWA micro-lending protocol on Stellar. Farmers tokenize livestock as NFTs and borrow USDC. Investors earn yield.",
};

// ── Static stats for the hero section ────────────────────────────────────────
const STATS = [
  { label: "Target TVL", value: "$1M+", sub: "USDC in lending pool" },
  { label: "Avg. APY", value: "12%", sub: "For liquidity providers" },
  { label: "Collateral Factor", value: "60%", sub: "Of appraised animal value" },
  { label: "Loan Duration", value: "180d", sub: "Maximum repayment window" },
];

// ── How-it-works steps ────────────────────────────────────────────────────────
const FARMER_STEPS = [
  {
    icon: "🐄",
    title: "Register Your Animal",
    description:
      "Submit your cattle RFID tag and vet report to the LumiFund oracle. Our system verifies the animal's health and appraises its USDC value.",
  },
  {
    icon: "🪙",
    title: "Mint an NFT",
    description:
      "The oracle signs a Soroban transaction minting a livestock NFT directly to your Stellar wallet — a permanent on-chain record of your asset.",
  },
  {
    icon: "💵",
    title: "Borrow USDC",
    description:
      "Lock your NFT as collateral and instantly receive up to 60% of its appraised value in USDC. No bank account required.",
  },
  {
    icon: "🔓",
    title: "Repay & Reclaim",
    description:
      "Repay the principal plus a 12% APR interest. Your NFT is returned and you can repeat the cycle for future harvests.",
  },
];

const INVESTOR_STEPS = [
  {
    icon: "🏦",
    title: "Deposit USDC",
    description:
      "Deposit any amount of USDC into the LumiFund liquidity pool. You receive lUSDC yield-bearing receipt tokens.",
  },
  {
    icon: "📈",
    title: "Earn Yield",
    description:
      "As farmers repay loans with 12% APR interest, your lUSDC share value increases. Yield is auto-compounded into the pool.",
  },
  {
    icon: "🌍",
    title: "Real-World Impact",
    description:
      "Your capital directly enables rural farmers in emerging markets to grow their livelihoods — backed by real, appraised assets.",
  },
];

export default function LandingPage() {
  return (
    <>
      {/* ── Hero ──────────────────────────────────────────────────────────── */}
      <section className="bg-hero-gradient text-white pt-24 pb-32 px-4 relative overflow-hidden">
        {/* decorative circles */}
        <div
          className="absolute top-0 right-0 w-96 h-96 bg-pasture-400 rounded-full opacity-10 translate-x-1/2 -translate-y-1/2"
          aria-hidden="true"
        />
        <div
          className="absolute bottom-0 left-0 w-64 h-64 bg-earth-300 rounded-full opacity-10 -translate-x-1/2 translate-y-1/2"
          aria-hidden="true"
        />

        <div className="max-w-4xl mx-auto text-center relative z-10">
          <span className="inline-block text-6xl mb-6" role="img" aria-label="cattle">
            🐄
          </span>
          <h1 className="text-5xl sm:text-6xl font-bold leading-tight mb-6">
            Tokenize Cattle.
            <br />
            <span className="text-pasture-300">Unlock Liquidity.</span>
          </h1>
          <p className="text-xl text-pasture-100 mb-4 max-w-2xl mx-auto leading-relaxed">
            LumiFund is a decentralized, real-world asset (RWA) micro-lending protocol
            built on Stellar. Rural farmers mint livestock NFTs and borrow USDC.
            Global investors earn 12% APY.
          </p>
          <p className="text-sm text-pasture-300 mb-10 font-mono">
            Powered by Soroban Smart Contracts · Settled in USDC · No banks required
          </p>

          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Link href="/farmer" className="btn-primary text-base px-8 py-4">
              🌾 I&apos;m a Farmer
            </Link>
            <Link href="/investor" className="btn-secondary text-base px-8 py-4 border-white/30 text-white hover:bg-white/10">
              📈 I&apos;m an Investor
            </Link>
          </div>
        </div>
      </section>

      {/* ── Stats bar ────────────────────────────────────────────────────── */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 -mt-10 relative z-10">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {STATS.map((stat) => (
            <div key={stat.label} className="stat-card text-center">
              <span className="text-3xl font-bold text-pasture-700">{stat.value}</span>
              <span className="text-xs text-earth-500 mt-1">{stat.sub}</span>
              <span className="text-xs font-semibold text-earth-700 uppercase tracking-wide">
                {stat.label}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* ── Mission Statement ─────────────────────────────────────────────── */}
      <section className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-20 text-center">
        <h2 className="text-3xl sm:text-4xl font-bold text-pasture-900 mb-6">
          Banking the Unbanked Through Real Assets
        </h2>
        <p className="text-lg text-earth-600 leading-relaxed max-w-2xl mx-auto">
          1.4 billion people worldwide are unbanked. Most are rural farmers whose
          greatest asset — their livestock — is invisible to the global financial
          system. LumiFund changes that by bringing cattle on-chain as verifiable,
          insured Real-World Assets, creating a bridge between physical wealth and
          global DeFi liquidity.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          {["Real-World Assets", "Stellar Network", "USDC Settlement", "No KYC for Farmers", "Soroban Contracts"].map(
            (tag) => (
              <span
                key={tag}
                className="px-3 py-1.5 rounded-full bg-pasture-100 text-pasture-700 text-sm font-medium"
              >
                {tag}
              </span>
            )
          )}
        </div>
      </section>

      {/* ── For Farmers ───────────────────────────────────────────────────── */}
      <section className="bg-earth-50 border-y border-earth-200 py-20 px-4">
        <div className="max-w-7xl mx-auto">
          <div className="text-center mb-12">
            <span className="text-4xl">🌾</span>
            <h2 className="text-3xl font-bold text-pasture-900 mt-4 mb-3">
              For Farmers
            </h2>
            <p className="text-earth-600 max-w-xl mx-auto">
              Turn your cattle into capital in four simple steps. No bank account,
              no credit history, no collateral beyond your animals.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {FARMER_STEPS.map((step, i) => (
              <div key={step.title} className="card relative">
                <div className="absolute -top-3 -left-3 w-8 h-8 rounded-full bg-pasture-600 text-white text-xs font-bold flex items-center justify-center">
                  {i + 1}
                </div>
                <div className="text-3xl mb-3">{step.icon}</div>
                <h3 className="font-semibold text-pasture-900 mb-2">{step.title}</h3>
                <p className="text-sm text-earth-600 leading-relaxed">
                  {step.description}
                </p>
              </div>
            ))}
          </div>
          <div className="text-center mt-10">
            <Link href="/farmer" className="btn-primary">
              Open Farmer Portal →
            </Link>
          </div>
        </div>
      </section>

      {/* ── For Investors ─────────────────────────────────────────────────── */}
      <section className="py-20 px-4">
        <div className="max-w-7xl mx-auto">
          <div className="text-center mb-12">
            <span className="text-4xl">📈</span>
            <h2 className="text-3xl font-bold text-pasture-900 mt-4 mb-3">
              For Investors
            </h2>
            <p className="text-earth-600 max-w-xl mx-auto">
              Deploy USDC into a high-yield, asset-backed lending pool. Every loan
              is secured by a real, appraised, and insured animal.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {INVESTOR_STEPS.map((step) => (
              <div key={step.title} className="card text-center">
                <div className="text-4xl mb-4">{step.icon}</div>
                <h3 className="font-semibold text-pasture-900 mb-2">{step.title}</h3>
                <p className="text-sm text-earth-600 leading-relaxed">
                  {step.description}
                </p>
              </div>
            ))}
          </div>
          <div className="text-center mt-10">
            <Link href="/investor" className="btn-primary">
              Open Investor Portal →
            </Link>
          </div>
        </div>
      </section>

      {/* ── Architecture Teaser ───────────────────────────────────────────── */}
      <section className="bg-pasture-900 text-white py-20 px-4">
        <div className="max-w-4xl mx-auto">
          <h2 className="text-3xl font-bold text-center mb-12">
            How It Works On-Chain
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-center">
            <div className="p-6 rounded-2xl bg-pasture-800">
              <div className="text-3xl mb-3">🔬</div>
              <h3 className="font-semibold text-pasture-200 mb-2 text-sm uppercase tracking-wider">
                Oracle Layer
              </h3>
              <p className="text-xs text-pasture-400 leading-relaxed">
                Node.js backend verifies RFID tags &amp; vet reports, then signs a
                Soroban transaction to mint the livestock NFT.
              </p>
            </div>
            <div className="p-6 rounded-2xl bg-pasture-800">
              <div className="text-3xl mb-3">🎨</div>
              <h3 className="font-semibold text-pasture-200 mb-2 text-sm uppercase tracking-wider">
                Livestock NFT
              </h3>
              <p className="text-xs text-pasture-400 leading-relaxed">
                Soroban contract stores breed, weight, appraised value, and health
                status. NFT serves as immutable on-chain collateral.
              </p>
            </div>
            <div className="p-6 rounded-2xl bg-pasture-800">
              <div className="text-3xl mb-3">🏦</div>
              <h3 className="font-semibold text-pasture-200 mb-2 text-sm uppercase tracking-wider">
                Lending Pool
              </h3>
              <p className="text-xs text-pasture-400 leading-relaxed">
                Investors deposit USDC and receive lUSDC shares. Farmers lock NFTs
                as collateral, borrow up to 60% LTV, and repay with 12% APR.
              </p>
            </div>
          </div>
          <div className="mt-10 p-4 rounded-xl bg-pasture-800/60 font-mono text-xs text-pasture-300 text-center">
            <span className="text-pasture-400">Farmer Wallet</span>
            {" → "}
            <span className="text-earth-300">Oracle API</span>
            {" → "}
            <span className="text-stellar-400">livestock_nft::mint()</span>
            {" → "}
            <span className="text-stellar-400">lending_pool::borrow()</span>
            {" → "}
            <span className="text-pasture-400">USDC to Farmer</span>
          </div>
        </div>
      </section>
    </>
  );
}
