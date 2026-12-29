# World Market Money Map + India Market Money Map (Nifty Edition)

Two editions in one Next.js app:

- **World** (`/`): global market size, ETF money flows, bonds, timeframe flows, analysis, trend, methods.
- **India** (`/india`): Nifty-edition market size, FII/DII, G-Sec and RBI liquidity, AMFI timeframe flows, analysis, trend, methods, plus the four India extras (primary-market drain, FII futures long/short, SIP vs redemptions, global spillover strip).

Shared pieces: styling, info tooltips, freshness strip, pie chart, World/India switch.

**World:** analysis only, not financial advice.  
**India:** analysis only, not SEBI-registered investment advice.

Missing or pending figures are shown as `pending` or `n/a`, never as `$0` or `₹0`. Partial windows are marked `*`. Every figure cites a source and date.

## Quick start

Requirements: Node.js 18.18+ (or 20+) and npm.

```bash
npm install
npm run dev        # http://localhost:3000  (World)
                   # http://localhost:3000/india
```

Production: `npm run build && npm start`.

The committed `data/*.json` files are snapshots, so the dashboard works after cloning with no API keys.

## On-demand data refresh

There are **no scheduled jobs**. Refresh only when you run a command or the manual GitHub Action.

```bash
python3 -m venv .venv && source .venv/bin/activate
pip install requests pandas yfinance openpyxl lxml beautifulsoup4 xlrd pypdf

# both editions
python3 pipeline/refresh.py

# India only
python3 pipeline/refresh.py --india-only

# World only
python3 pipeline/refresh.py --global-only
```

GitHub: Actions → **On-demand data refresh** → Run workflow (`workflow_dispatch` only).

### Optional keys

| Variable | Used for | If missing |
|---|---|---|
| `GROQ_API_KEY` | Trend & Conclusion prose | Tables still build. UI shows **summary not generated — add GROQ_API_KEY**. No fabricated summary. |
| `GROQ_MODEL` | Optional Groq model override | Defaults to `openai/gpt-oss-120b` |
| `FRED_API_KEY` | Optional FRED API | World cash-pool CSVs can still be fetched without a key; if a fetch fails the series stays pending/`n/a`. |

Never commit keys.

## Deploy to Vercel

This repo is Vercel-ready (`vercel.json`, Next.js defaults). The owner deploys; this project is not published on Grok Build.

1. Import `https://github.com/arthpooj-ai/world-market-money-map-starter` in Vercel (or the fork you use).
2. Framework: Next.js. Build command `npm run build`. Output: default.
3. No env vars are required to **serve** the committed snapshots.
4. Optional: add `GROQ_API_KEY` only if you later run the pipeline in CI; the Vercel site itself reads static JSON.
5. After a data refresh, commit the new `data/*.json` and redeploy (or let Vercel rebuild from the push).

## World pipeline (`pipeline/`)

Same steps as the starter. Run from the repo root, or use `python3 pipeline/refresh.py --global-only`.

| Step | Command | Writes |
|---|---|---|
| 1 | `python3 pipeline/build_snapshot.py` | `data/snapshot.json` |
| 2 | `python3 pipeline/build_bond.py` | `data/bond.json` |
| 3 | `python3 pipeline/issuer_flows.py` | `data/issuer_flows.json` |
| 4 | `python3 pipeline/build_flows_tf.py` | `data/flows_tf.json` |
| 5 | `python3 pipeline/build_all_assets.py` | updates flows; writes `data/cash_sources.json` |
| 6 | `python3 pipeline/build_returns.py` | `data/returns.json` |
| 7 | `python3 pipeline/build_trend.py` | `data/trend.json` |

ICI money-market assets in `data/ici.json` stay hand-entered because ici.org blocks automated downloads.

## India pipeline

| Command | Writes | Sources |
|---|---|---|
| `python3 pipeline/build_india.py` | `data/india.json` | NSE allIndices, FII/DII, market cap, archives, participant OI, delivery bhavcopy, IPO list; NSDL daily FPI; AMFI monthly XLS + NAV; FBIL G-Sec and T-bill; RBI repo and WSS deposits; Yahoo Finance prices |
| `python3 pipeline/build_india_trend.py` | `data/india_trend.json` | Computed AMFI/NSDL tables + Groq if keyed |

Helpers: `pipeline/india_http.py`.

## Data rules

- Real published data only. No invented numbers, no interpolation of missing periods.
- Pending/missing is never drawn as zero.
- If a source is blocked (NSDL fortnightly HTML, AMFI SIP file, CCIL stock split, AAA curve, RBI M3/LAF, Yahoo constituent market caps), the fetcher records `pending` and the reason on Methods & Sources.

## Disclaimer

Analysis and education only. Not financial advice. India edition: not SEBI-registered investment advice.
