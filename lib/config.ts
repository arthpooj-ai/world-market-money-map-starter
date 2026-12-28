export type FlowAsset = {
  t: string; label: string; group: 'US stocks' | 'Cash (T-bills)' | 'US bonds' | 'Gold' | 'Abroad';
  country?: string; node: string; lonlat: [number, number];
};
// Map nodes: where an ETF's money "lands". US-listed ETFs only (US investors' money).
export const NODES: Record<string, { name: string; lonlat: [number, number]; side?: 'l' | 'r' | 'b' }> = {
  WALLET: { name: 'Investors (US-listed ETF buyers & sellers)', lonlat: [-140, 28] },
  US: { name: 'US stocks', lonlat: [-96, 40] },
  CASH: { name: 'Cash / T-bills', lonlat: [-72, 22], side: 'b' },
  BONDS: { name: 'US Treasuries & bonds', lonlat: [-52, 38] },
  GOLD: { name: 'Gold', lonlat: [-40, 12] },
  JP: { name: 'Japan', lonlat: [139, 37] },
  CN: { name: 'China', lonlat: [104, 34], side: 'l' },
  HK: { name: 'Hong Kong', lonlat: [114.2, 22.3], side: 'b' },
  KR: { name: 'South Korea', lonlat: [127.8, 38], side: 'l' },
  TW: { name: 'Taiwan', lonlat: [121, 23.7] },
  IN: { name: 'India', lonlat: [79, 22], side: 'b' },
  UK: { name: 'UK', lonlat: [-2, 53], side: 'l' },
  EZ: { name: 'Continental Europe', lonlat: [10, 48] },
  CA: { name: 'Canada', lonlat: [-106, 56] },
  BR: { name: 'Brazil', lonlat: [-52, -10] },
  AU: { name: 'Australia', lonlat: [134, -25] },
  SA: { name: 'Saudi Arabia', lonlat: [45, 24] },
  EM: { name: 'Emerging mkts (broad)', lonlat: [20, 5] },
  DM: { name: 'Developed ex-US (broad)', lonlat: [25, 62] },
};
export const FLOW_ETFS: FlowAsset[] = [
  { t: 'SPY', label: 'SPDR S&P 500', group: 'US stocks', node: 'US', lonlat: NODES.US.lonlat },
  { t: 'IVV', label: 'iShares Core S&P 500', group: 'US stocks', node: 'US', lonlat: NODES.US.lonlat },
  { t: 'QQQ', label: 'Invesco QQQ (Nasdaq-100)', group: 'US stocks', node: 'US', lonlat: NODES.US.lonlat },
  { t: 'QQQM', label: 'Invesco Nasdaq-100 (QQQM)', group: 'US stocks', node: 'US', lonlat: NODES.US.lonlat },
  { t: 'SGOV', label: 'iShares 0-3M Treasury', group: 'Cash (T-bills)', node: 'CASH', lonlat: NODES.CASH.lonlat },
  { t: 'BIL', label: 'SPDR 1-3M T-Bill', group: 'Cash (T-bills)', node: 'CASH', lonlat: NODES.CASH.lonlat },
  { t: 'SHV', label: 'iShares Short Treasury', group: 'Cash (T-bills)', node: 'CASH', lonlat: NODES.CASH.lonlat },
  { t: 'TFLO', label: 'iShares Treasury Floating Rate', group: 'Cash (T-bills)', node: 'CASH', lonlat: NODES.CASH.lonlat },
  { t: 'TLT', label: 'iShares 20+Y Treasury', group: 'US bonds', node: 'BONDS', lonlat: NODES.BONDS.lonlat },
  { t: 'IEF', label: 'iShares 7-10Y Treasury', group: 'US bonds', node: 'BONDS', lonlat: NODES.BONDS.lonlat },
  { t: 'SHY', label: 'iShares 1-3Y Treasury', group: 'US bonds', node: 'BONDS', lonlat: NODES.BONDS.lonlat },
  { t: 'GOVT', label: 'iShares US Treasury', group: 'US bonds', node: 'BONDS', lonlat: NODES.BONDS.lonlat },
  { t: 'AGG', label: 'iShares Core US Aggregate', group: 'US bonds', node: 'BONDS', lonlat: NODES.BONDS.lonlat },
  { t: 'GLD', label: 'SPDR Gold Shares', group: 'Gold', node: 'GOLD', lonlat: NODES.GOLD.lonlat },
  { t: 'IAU', label: 'iShares Gold Trust', group: 'Gold', node: 'GOLD', lonlat: NODES.GOLD.lonlat },
  { t: 'EWJ', label: 'iShares MSCI Japan', group: 'Abroad', country: 'Japan', node: 'JP', lonlat: NODES.JP.lonlat },
  { t: 'MCHI', label: 'iShares MSCI China', group: 'Abroad', country: 'China', node: 'CN', lonlat: NODES.CN.lonlat },
  { t: 'FXI', label: 'iShares China Large-Cap', group: 'Abroad', country: 'China', node: 'CN', lonlat: NODES.CN.lonlat },
  { t: 'KWEB', label: 'KraneShares China Internet', group: 'Abroad', country: 'China', node: 'CN', lonlat: NODES.CN.lonlat },
  { t: 'ASHR', label: 'Xtrackers China A-shares', group: 'Abroad', country: 'China', node: 'CN', lonlat: NODES.CN.lonlat },
  { t: 'EWH', label: 'iShares MSCI Hong Kong', group: 'Abroad', country: 'Hong Kong', node: 'HK', lonlat: NODES.HK.lonlat },
  { t: 'EWY', label: 'iShares MSCI South Korea', group: 'Abroad', country: 'South Korea', node: 'KR', lonlat: NODES.KR.lonlat },
  { t: 'EWT', label: 'iShares MSCI Taiwan', group: 'Abroad', country: 'Taiwan', node: 'TW', lonlat: NODES.TW.lonlat },
  { t: 'INDA', label: 'iShares MSCI India', group: 'Abroad', country: 'India', node: 'IN', lonlat: NODES.IN.lonlat },
  { t: 'EWU', label: 'iShares MSCI UK', group: 'Abroad', country: 'UK', node: 'UK', lonlat: NODES.UK.lonlat },
  { t: 'EZU', label: 'iShares MSCI Eurozone', group: 'Abroad', country: 'Euro area', node: 'EZ', lonlat: NODES.EZ.lonlat },
  { t: 'IEUR', label: 'iShares Core MSCI Europe', group: 'Abroad', country: 'Euro area', node: 'EZ', lonlat: NODES.EZ.lonlat },
  { t: 'EWG', label: 'iShares MSCI Germany', group: 'Abroad', country: 'Germany', node: 'EZ', lonlat: NODES.EZ.lonlat },
  { t: 'EWL', label: 'iShares MSCI Switzerland', group: 'Abroad', country: 'Switzerland', node: 'EZ', lonlat: NODES.EZ.lonlat },
  { t: 'EWC', label: 'iShares MSCI Canada', group: 'Abroad', country: 'Canada', node: 'CA', lonlat: NODES.CA.lonlat },
  { t: 'EWZ', label: 'iShares MSCI Brazil', group: 'Abroad', country: 'Brazil', node: 'BR', lonlat: NODES.BR.lonlat },
  { t: 'EWA', label: 'iShares MSCI Australia', group: 'Abroad', country: 'Australia', node: 'AU', lonlat: NODES.AU.lonlat },
  { t: 'KSA', label: 'iShares MSCI Saudi Arabia', group: 'Abroad', country: 'Saudi Arabia', node: 'SA', lonlat: NODES.SA.lonlat },
  { t: 'EEM', label: 'iShares MSCI Emerging Mkts', group: 'Abroad', country: 'Emerging (broad)', node: 'EM', lonlat: NODES.EM.lonlat },
  { t: 'IEMG', label: 'iShares Core MSCI EM', group: 'Abroad', country: 'Emerging (broad)', node: 'EM', lonlat: NODES.EM.lonlat },
  { t: 'EFA', label: 'iShares MSCI EAFE', group: 'Abroad', country: 'Developed ex-US (broad)', node: 'DM', lonlat: NODES.DM.lonlat },
];
export const FX = [
  { s: 'EURUSD=X', label: 'Euro' }, { s: 'JPYUSD=X', label: 'Japanese yen' }, { s: 'CNYUSD=X', label: 'Chinese yuan' },
  { s: 'GBPUSD=X', label: 'British pound' }, { s: 'INRUSD=X', label: 'Indian rupee' }, { s: 'KRWUSD=X', label: 'Korean won' },
  { s: 'TWDUSD=X', label: 'Taiwan dollar' }, { s: 'CADUSD=X', label: 'Canadian dollar' }, { s: 'CHFUSD=X', label: 'Swiss franc' },
  { s: 'BRLUSD=X', label: 'Brazilian real' },
];
export const MACRO = [
  { s: '^IRX', label: '3-month T-bill yield', unit: '%' }, { s: '^FVX', label: '5-year Treasury yield', unit: '%' },
  { s: '^TNX', label: '10-year Treasury yield', unit: '%' }, { s: '^TYX', label: '30-year Treasury yield', unit: '%' },
  { s: 'DX-Y.NYB', label: 'US Dollar Index (DXY)', unit: '' }, { s: '^VIX', label: 'VIX (S&P 500 volatility)', unit: '' },
  { s: '^GSPC', label: 'S&P 500', unit: '' }, { s: '^DJI', label: 'Dow Jones Industrial Average', unit: '' }, { s: '^IXIC', label: 'Nasdaq Composite', unit: '' }, { s: '^NDX', label: 'Nasdaq-100', unit: '' },
];

/** The FOMC decision the post-FOMC windows are measured from (Fed statement 9 Dec 2026, 2:00 pm ET). */
export const FOMC = { date: '2026-12-09', label: 'FOMC decision, Wed 9 Dec 2026' };

export type BondBucket = { id: string; label: string; color: string; blurb: string; etfs: { t: string; label: string }[] };
export const BOND_BUCKETS: BondBucket[] = [
  { id: 'cash', label: 'Cash / T-bills', color: '#0f766e', blurb: 'Treasury bills up to about 1 year: the “parking spot” for cash. Price barely moves.', etfs: [{ t: 'BIL', label: 'SPDR 1-3 Month T-Bill' }, { t: 'SGOV', label: 'iShares 0-3 Month Treasury' }, { t: 'SHV', label: 'iShares Short Treasury' }] },
  { id: 'short', label: 'Short / Intermediate Treasuries', color: '#1d4ed8', blurb: '1-10 year Treasuries. Sensitive to where investors think the Fed funds rate is heading.', etfs: [{ t: 'SHY', label: 'iShares 1-3 Year Treasury' }, { t: 'IEF', label: 'iShares 7-10 Year Treasury' }] },
  { id: 'long', label: 'Long Treasuries', color: '#6d28d9', blurb: '20+ year Treasuries. The most price-sensitive to a change in yields (longest duration).', etfs: [{ t: 'TLT', label: 'iShares 20+ Year Treasury' }, { t: 'EDV', label: 'Vanguard Extended Duration Treasury' }] },
  { id: 'agg', label: 'Broad Aggregate / Core', color: '#0369a1', blurb: 'The whole US investment-grade bond market in one fund (Treasuries, mortgage bonds, corporates).', etfs: [{ t: 'AGG', label: 'iShares Core US Aggregate' }, { t: 'BND', label: 'Vanguard Total Bond Market' }] },
  { id: 'ig', label: 'US Corporate Investment Grade', color: '#b45309', blurb: 'Bonds of companies with strong credit ratings. Pays a bit more than Treasuries for credit risk.', etfs: [{ t: 'LQD', label: 'iShares iBoxx $ Investment Grade Corporate' }] },
  { id: 'hy', label: 'US High Yield (junk)', color: '#be185d', blurb: 'Bonds of weaker companies. Pays more, but falls with stocks when investors get nervous.', etfs: [{ t: 'HYG', label: 'iShares iBoxx $ High Yield Corporate' }, { t: 'JNK', label: 'SPDR Bloomberg High Yield' }] },
  { id: 'tips', label: 'TIPS (inflation-protected)', color: '#65a30d', blurb: 'Treasury bonds whose principal rises with US consumer inflation.', etfs: [{ t: 'TIP', label: 'iShares TIPS Bond' }] },
  { id: 'intl', label: 'International / Sovereign / EM', color: '#9333ea', blurb: 'Bonds issued abroad: non-US government bonds and emerging-market dollar bonds.', etfs: [{ t: 'BNDX', label: 'Vanguard Total International Bond' }, { t: 'EMB', label: 'iShares J.P. Morgan USD Emerging Markets Bond' }, { t: 'IGOV', label: 'iShares International Treasury Bond' }] },
];
export const BOND_ETF_TICKERS = BOND_BUCKETS.flatMap((b) => b.etfs.map((e) => e.t));
