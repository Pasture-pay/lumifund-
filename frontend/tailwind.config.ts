import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        // Earthy tones — LumiFund brand palette
        earth: {
          50: "#faf7f2",
          100: "#f2ead8",
          200: "#e4d2b0",
          300: "#d4b47e",
          400: "#c49558",
          500: "#b87d3c",
          600: "#9e6530",
          700: "#7e4e28",
          800: "#663f24",
          900: "#543423",
        },
        pasture: {
          50: "#f1f8f1",
          100: "#ddf0dc",
          200: "#bce0bb",
          300: "#8dc88c",
          400: "#5bac5a",
          500: "#3a9039",
          600: "#2b742b",
          700: "#245c24",
          800: "#1f4a20",
          900: "#1b3d1c",
        },
        // Accent — Stellar blue for Web3 elements
        stellar: {
          400: "#7dd3fc",
          500: "#38bdf8",
          600: "#0ea5e9",
          700: "#0284c7",
        },
      },
      fontFamily: {
        sans: ["Inter", "system-ui", "sans-serif"],
        mono: ["JetBrains Mono", "Menlo", "monospace"],
      },
      backgroundImage: {
        "hero-gradient":
          "linear-gradient(135deg, #1b3d1c 0%, #2b742b 50%, #3a9039 100%)",
        "card-gradient":
          "linear-gradient(145deg, #faf7f2 0%, #f2ead8 100%)",
      },
    },
  },
  plugins: [],
};

export default config;
