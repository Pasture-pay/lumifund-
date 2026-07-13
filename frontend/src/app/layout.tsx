import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "LumiFund — Livestock-Backed DeFi Lending",
  description:
    "Tokenize cattle. Unlock liquidity. Global DeFi for rural farmers built on Stellar.",
  keywords: ["Stellar", "DeFi", "RWA", "livestock", "micro-lending", "Soroban"],
  openGraph: {
    title: "LumiFund",
    description: "Livestock-Backed Micro-Lending Protocol on Stellar",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>
        {/* Global navigation */}
        <nav className="fixed top-0 left-0 right-0 z-50 bg-white/90 backdrop-blur-md border-b border-earth-200">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex items-center justify-between h-16">
              {/* Logo */}
              <a href="/" className="flex items-center gap-2 group">
                <span className="text-2xl" role="img" aria-label="cattle">
                  🐄
                </span>
                <span className="font-bold text-xl text-pasture-800 group-hover:text-pasture-600 transition-colors">
                  LumiFund
                </span>
                <span className="hidden sm:inline text-xs text-earth-400 font-normal ml-1">
                  by PasturePay
                </span>
              </a>

              {/* Nav links */}
              <div className="hidden md:flex items-center gap-6">
                <a
                  href="/"
                  className="text-sm text-earth-600 hover:text-pasture-700 font-medium transition-colors"
                >
                  Protocol
                </a>
                <a
                  href="/farmer"
                  className="text-sm text-earth-600 hover:text-pasture-700 font-medium transition-colors"
                >
                  Farmer Portal
                </a>
                <a
                  href="/investor"
                  className="text-sm text-earth-600 hover:text-pasture-700 font-medium transition-colors"
                >
                  Investor Portal
                </a>
                <a
                  href="https://github.com/lumifund"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-sm text-earth-600 hover:text-pasture-700 font-medium transition-colors"
                  aria-label="GitHub repository (opens in new tab)"
                >
                  GitHub ↗
                </a>
              </div>

              {/* Wallet button placeholder — rendered client-side */}
              <div id="wallet-mount" className="flex items-center">
                <a href="/farmer" className="btn-primary text-xs px-4 py-2">
                  Launch App
                </a>
              </div>
            </div>
          </div>
        </nav>

        {/* Main content */}
        <main className="pt-16 min-h-screen">{children}</main>

        {/* Footer */}
        <footer className="bg-pasture-900 text-pasture-200 py-12 mt-20">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              <div>
                <div className="flex items-center gap-2 mb-3">
                  <span className="text-xl">🐄</span>
                  <span className="font-bold text-white">LumiFund</span>
                </div>
                <p className="text-sm text-pasture-300 leading-relaxed">
                  Tokenize cattle. Unlock liquidity.
                  <br />
                  Global DeFi for rural farmers.
                </p>
              </div>
              <div>
                <h3 className="text-sm font-semibold text-white mb-3 uppercase tracking-wider">
                  Protocol
                </h3>
                <ul className="space-y-2 text-sm">
                  <li>
                    <a href="/farmer" className="hover:text-white transition-colors">
                      Farmer Portal
                    </a>
                  </li>
                  <li>
                    <a href="/investor" className="hover:text-white transition-colors">
                      Investor Portal
                    </a>
                  </li>
                </ul>
              </div>
              <div>
                <h3 className="text-sm font-semibold text-white mb-3 uppercase tracking-wider">
                  Resources
                </h3>
                <ul className="space-y-2 text-sm">
                  <li>
                    <a
                      href="https://stellar.org"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="hover:text-white transition-colors"
                    >
                      Stellar Network
                    </a>
                  </li>
                  <li>
                    <a
                      href="https://soroban.stellar.org"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="hover:text-white transition-colors"
                    >
                      Soroban Docs
                    </a>
                  </li>
                </ul>
              </div>
            </div>
            <div className="border-t border-pasture-700 mt-8 pt-6 text-center text-xs text-pasture-400">
              © {new Date().getFullYear()} LumiFund / PasturePay. Built on Stellar.
            </div>
          </div>
        </footer>
      </body>
    </html>
  );
}
