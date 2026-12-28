# World Market Money Map (starter)

A multi-tab Next.js dashboard that shows how big the world's stock markets are and where money is flowing between asset classes, countries and sectors. It comes with a Python data pipeline and a set of ready-made `data/*.json` snapshots, so you can run it as-is and then build your own datasets or dashboards on top of it.

**Analysis and education only, not financial advice.**

## What the dashboard shows

| Tab | What it shows |
|---|---|
| **Market size** | Global stock-market capitalisation as a pie chart, with labels in the form "Country - Index", leader lines and a legend. The US is split without double counting into S&P 500 + Nasdaq overlap, S&P 500 only, Nasdaq only, and NYSE & others. Also includes a market-cap-vs-GDP check. |
| **Where money is flowing** | ETF creations and redemptions (money moving into and out of funds), prices, volume, FX, Treasury yields and money-market fund assets, with an animated flow map. |
| **Bond market** | Global bond-market size by country and segment (BIS), US Treasury yields and the yield curve, bond ETF flows, and moves around FOMC meetings. |
| **Money flows by timeframe** | Net ETF fund flows over 1W / 1M / 3M / 6M / 1Y / 3Y, shown as a heatmap and as balanced from→to charts. The **All assets (cross-market)** view puts US and international equities, US Treasuries, US corporate and aggregate bonds, foreign government and EM bonds, cash/T-bills, gold and silver, and oil and broad commodities in one chart. The balancing node is **Net new money from outside tracked ETFs** (or **Net money leaving ETFs**). Below it, **Where does "new money" actually come from?** compares that figure with official Fed, BEA and ICI cash pools. The tab also has a monthly-pace trend chart, a per-timeframe insights section (pattern and mood), and a toggle for returns. |
| **Where money is moving now** | A synthesis of where money is moving across the timeframes, with equity and bonds kept separate. |
| **Country heatmap** | Returns of country ETFs (in USD) and local indices, with ETF flows. |
| **Trend & Conclusion** | Walks from 3Y down to 1W for equity, US sectors and bonds, with plain-English summaries and conclusions written by a free LLM (Groq) and checked against the computed flow tables. |
| **Methods & sources** | Every source, with method notes and as-of dates. |

A data-freshness strip at the top of every tab shows when the data was last built and the latest date available from each source. Missing or pending data is shown as pending or n/a, never as $0.

## Quick start

Requirements: Node.js 18.18+ (or 20+) and npm.

```bash
git clone https://github.com/arniehelpx/world-market-money-map-starter.git
cd world-market-money-map-starter
npm install
npm run dev        # http://localhost:3000
```

For production: `npm run build && npm start`. The app also deploys to Vercel with the default Next.js settings.

The committed `data/*.json` files are snapshots, so the dashboard works straight after cloning with no API keys.

## Data pipeline (`pipeline/`)

Requirements: Python 3.10+.

```bash
python3 -m venv .venv && source .venv/bin/activate
pip install requests pandas yfinance openpyxl lxml
```

Run the scripts from the repository root, in this order when you refresh everything:

| Step | Command | Writes | Sources |
|---|---|---|---|
| 1 | `python3 pipeline/build_snapshot.py` | `data/snapshot.json` | WFE monthly exchange statistics, LSE factsheet, Nasdaq screener, S&P 500 list (Wikipedia), Nasdaq-100, FRED and IMF GDP, Yahoo Finance |
| 2 | `python3 pipeline/build_bond.py` | `data/bond.json` | BIS debt securities statistics, US Treasury daily yield curve, FRED, Yahoo Finance |
| 3 | `python3 pipeline/issuer_flows.py` | `data/issuer_flows.json` | Issuer shares-outstanding history (iShares download API, SSGA navhist xlsx, KraneShares), cross-checked against ETFIQ |
| 4 | `python3 pipeline/build_flows_tf.py` | `data/flows_tf.json` | ETFIQ per-fund flow history (`https://etfiq.com/data/flows/funds/<ticker>.json`), extended with issuer shares-outstanding flows; AUM from Yahoo Finance |
| 5 | `python3 pipeline/build_all_assets.py` | adds commodity and foreign-bond ETFs and the `all` bucket group to `data/flows_tf.json`; writes `data/cash_sources.json` | ETFIQ, iShares, SSGA, FRED (`DPSACBW027SBOG` bank deposits H.8, `WRMFNS` retail money funds H.6, `MMMFFAQ027S` money funds Z.1, `M2SL` M2, `PMSAVE` personal saving BEA, `FDHBFIN` foreign holdings of Treasuries Z.1), ICI |
| 6 | `python3 pipeline/build_returns.py` | `data/returns.json` | Yahoo Finance prices, US Treasury yields |
| 7 | `python3 pipeline/build_trend.py` | `data/trend.json` | `data/flows_tf.json` plus Groq (optional, see below) |

Helpers: `pipeline/issuer_lib.py` (iShares/SSGA download and parsing), `pipeline/trend_tables.py` (bucket tables for the trend tab), `pipeline/us_split.py` (offline US split from downloaded screener CSVs), `pipeline/slices.json` (market-size slice definitions).

Notes:
- **ICI money-market fund assets** (`data/ici.json`) are entered by hand from the weekly ICI release, because ici.org blocks automated downloads.
- **Flow convention:** daily flow = (shares outstanding today − shares outstanding on the previous day) × previous NAV, the same convention ETFIQ uses.
- **Coverage gaps:** some funds publish later than others, and some (for example Vanguard funds such as VOO and BNDX) have no daily history. Those are marked partial or unavailable rather than filled in. Daily ETF flow history starts around May 2025, so 3Y figures are partial.
- `BIS_CACHE=/path/to/bis.csv` lets `build_bond.py` reuse a downloaded BIS file. `/tmp/ret/etfiq_all.json`, if present, is used as an optional ETFIQ cache by `build_flows_tf.py`.

### Optional: LLM trend summaries (Groq)

`build_trend.py` calls Groq's free API tier to write the Trend & Conclusion text. Set your key as an environment variable. Never commit it.

```bash
export GROQ_API_KEY=your_key_here          # read only via os.environ.get("GROQ_API_KEY")
export GROQ_MODEL=openai/gpt-oss-120b      # optional
python3 pipeline/build_trend.py
```

The script checks that every dollar figure in the LLM output appears in the computed tables, and retries if one doesn't. Set `TREND_PROMPT_DUMP=/path/to/prompt.txt` to save the prompt for inspection. Without a key, the rest of the dashboard still works from the committed `data/trend.json`.

## Building new data on top of this repo

- **Add or swap tickers and buckets.** The bucket definitions live in `pipeline/build_flows_tf.py` (`EQ`, `SECT`, `BD`) and `pipeline/build_all_assets.py` (`NEW` and the `all` groups). The iShares portfolio IDs are in the `ISH` maps, and SSGA funds are listed in `SSGA`. Add the matching display labels in `lib/flowtf.ts` and `lib/config.ts`.
- **`data/flows_tf.json` schema.**
  - `latestFlowDate`: the end date of the windows.
  - `groups`: `equity`, `sectors`, `bond` and `all`, each mapping a bucket id to its list of tickers.
  - `funds`: one entry per ticker with `status`, `name`, `coverage`, `etfiqAsOf`, `daily` (a list of `[date, flow_usd]`), and monthly flows where available.
  - `sources`: source notes shown in the UI.
- **Other data files.** `data/cash_sources.json` holds the FRED series (`series`) and ICI weeks. `data/trend.json` holds the bucket tables and the LLM output. `data/snapshot.json`, `data/bond.json`, `data/returns.json` and `data/issuer_flows.json` feed the market-size, bond, returns and flow tabs.
- **Add a tab.** Create a component in `components/` and register it in the `TABS` list in `components/Dashboard.tsx`. Each tab is reachable by URL hash (for example `#trend`).
- **Add a new dataset.** Write a pipeline script that outputs a JSON file in `data/`, import it in a component or in `lib/data.ts`, and document the source in `components/MethodsTab.tsx`.

## Data sources and attribution

Market data comes from public sources: WFE, LSE, Nasdaq, Wikipedia, FRED (Federal Reserve / BEA), the US Treasury, BIS, ICI, Yahoo Finance, issuer websites (iShares, SSGA, KraneShares) and ETFIQ. ETFIQ data is free with attribution; see https://etfiq.com/license/. Check each provider's terms before redistributing data.

## Disclaimer

This project is for analysis and education only. It is not financial advice. ETF flows show net creations and redemptions of US-listed funds. They do not trace individual dollars from one asset to another.
