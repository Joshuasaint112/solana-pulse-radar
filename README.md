# Solana Pulse & Pool Survival Radar

**Live Demo:** https://joshuasaint112.github.io/solana-pulse-radar/


Solana Pulse & Pool Survival Radar is a lightweight, browser-based onchain analytics and media briefing dashboard built for the **Long Tail: Analytics, Data & Media with CoinGecko Data** hackathon. It translates live Solana DEX liquidity, FDV ratios, pool age, and 24-hour buy/sell order flow into plain-English **Pool Survival Scores (0–100)** and one-click shareable daily briefings.

*Market & Onchain Data powered by [CoinGecko API](https://coingecko.com).*

---

## Screenshots

![Solana Pulse Overview](Screenshot%202026-12-05%20020159.png)
![Token Liquidity & Survival Inspector](Screenshot%202026-12-05%20020408.png)
![Pool Survival Radar Table](Screenshot%202026-12-05%20020450.png)

---

## How CoinGecko API is used

* **Live Multi-Currency Price Feed (`/simple/price`):** Fetches real-time Solana (`SOL`) prices in **USD**, **Ghana Cedis (`GHS`)**, and **Nigerian Naira (`NGN`)** alongside 24-hour percentage change so global and emerging-market contributors can track local purchasing power.
* **Solana DEX Pool Discovery (`/onchain/networks/solana/trending_pools` & `/new_pools`):** Streams active trending pools and newly launched Solana DEX pools, comparing reserve liquidity (`reserve_in_usd`), 24h volume (`volume_usd.h24`), FDV, pool creation age (`pool_created_at`), and 24h buy/sell transaction counts.
* **On-Demand Token & Pool Inspector (`/onchain/networks/solana/tokens/{mint}` & `/pools`):** Lets users paste any Solana SPL token mint address (with quick presets for `SOL`, `JUP`, `BONK`, and `WIF`) to evaluate liquidity depth, Liquidity-to-FDV ratio, daily turnover, and slippage risk.
* **Client-Side Caching & Optional Pro Key Support:** Uses a 60-second in-memory/session cache to respect rate limits on public endpoints while allowing users to optionally enter their own CoinGecko Analyst/Pro API key (`x-cg-pro-api-key`), stored strictly in browser `localStorage` and never committed to source control.

---

## How Solana is used

* **Native Solana SPL Token Mint Analysis:** Validates base58 Solana mint addresses (32–44 characters) and queries onchain pool reserves across Solana decentralized exchanges (Raydium, Orca, Meteora, PumpSwap, etc.).
* **Pool Survival Scoring Engine:** Evaluates Solana liquidity pools across five onchain risk dimensions—**Liquidity Depth (40 pts)**, **Liquidity-to-FDV Backing (25 pts)**, **24h Volume-to-Liquidity Turnover (15 pts)**, **Pool Age Track Record (10 pts)**, and **24h Buy/Sell Order Balance (10 pts)**—generating plain-English risk verdicts to help users avoid thin-liquidity traps.
* **Automated Daily Media Briefing Generator:** Synthesizes live Solana DEX trends, deepest new pools, and fragile micro-pools into a ready-to-copy market recap for X threads and newsletters.

---

## Setup & Running Locally

No build tools, backend servers, or API keys are required to run this project:

1. Clone or download this repository:
   ```bash
   git clone https://github.com
   cd solana-pulse-radar
   ```
2. Open `index.html` directly in any modern web browser (Chrome, Edge, Firefox, or Brave), or serve the folder with any static server:
   ```bash
   npx serve .
   ```
3. *(Optional)* Copy `.env.example` for reference, or paste a CoinGecko Analyst/Pro API key into the **Paste CG-Pro API Key** input at the bottom of the webpage (stored locally in your browser's `localStorage`).
