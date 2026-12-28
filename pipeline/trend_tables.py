"""Bucket flow tables for the Trend & Conclusion tab. Ports lib/flowtf.ts (same windows, same partial rules)."""
import json, os, calendar
from datetime import date, timedelta

ROOT = os.path.join(os.path.dirname(__file__), '..')
TF = json.load(open(os.path.join(ROOT, 'data', 'flows_tf.json')))
PERIODS = [('1W', 7, 0), ('1M', 0, 1), ('3M', 0, 3), ('6M', 0, 6), ('1Y', 0, 12), ('3Y', 0, 36)]
TREND_ORDER = ['3Y', '1Y', '6M', '3M', '1M', '1W']
EQ_LABELS = {'us_large': 'US large cap (SPY, IVV)', 'us_tech': 'US tech / growth (QQQ, QQQM)', 'us_dow': 'US Dow / value (DIA)', 'dev_exus': 'Developed ex-US (EFA)', 'europe': 'Europe (EZU)', 'japan': 'Japan (EWJ)', 'uk': 'UK (EWU)', 'em': 'Emerging markets (EEM, IEMG)', 'china': 'China (MCHI, FXI, KWEB)', 'india': 'India (INDA)', 'korea': 'Korea (EWY)', 'taiwan': 'Taiwan (EWT)'}
SECT_LABELS = {'XLK': 'Technology (XLK)', 'XLF': 'Financials (XLF)', 'XLE': 'Energy (XLE)', 'XLV': 'Health care (XLV)', 'XLI': 'Industrials (XLI)', 'XLY': 'Consumer discretionary (XLY)', 'XLP': 'Consumer staples (XLP)', 'XLU': 'Utilities (XLU)', 'XLB': 'Materials (XLB)', 'XLRE': 'Real estate (XLRE)', 'XLC': 'Communication services (XLC)'}
BD_LABELS = {'cash': 'Cash / T-bills (BIL, SGOV, SHV)', 'short_tsy': 'Short Treasuries (SHY)', 'int_tsy': 'Intermediate Treasuries (IEF)', 'long_tsy': 'Long Treasuries (TLT)', 'agg': 'US aggregate (AGG)', 'ig': 'IG corporate (LQD)', 'hy': 'High yield (HYG, JNK)', 'tips': 'TIPS (TIP)', 'intl_em': 'International / EM bonds (EMB, IGOV)'}
LABELS = {'equity': EQ_LABELS, 'sectors': SECT_LABELS, 'bond': BD_LABELS}

def shift(d, days, months):
    x = date.fromisoformat(d)
    if days: return (x - timedelta(days=days)).isoformat()
    y, m = x.year, x.month - months
    while m <= 0: m += 12; y -= 1
    return date(y, m, min(x.day, calendar.monthrange(y, m)[1])).isoformat()

def next_month(m):
    y, mo = map(int, m.split('-'))
    return f'{y+1}-01' if mo == 12 else f'{y}-{mo+1:02d}'

def fund_window(t, p, end):
    f = TF['funds'].get(t); start = shift(end, p[1], p[2])
    if not f or f.get('status') != 'ok': return None, 'na'
    daily_all = f.get('daily') or []
    if not daily_all: return None, 'na'
    daily = [(d, v) for d, v in daily_all if d <= end]
    latest = daily[-1][0] if daily else None
    tail = bool(latest and latest < end)
    if f.get('dailyFrom') and f['dailyFrom'] <= start:
        rows = [v for d, v in daily if d > start]
        if not rows: return None, 'na'
        return sum(rows), ('partial' if tail else 'ok')
    monthly = dict(f.get('monthly') or [])
    if not f.get('monthlyFrom') or f['monthlyFrom'] > start[:7]: return None, 'na'
    m = start[:7]; months = []
    while m < end[:7]: months.append(m); m = next_month(m)
    if any(x not in monthly for x in months): return None, 'na'
    dec = sum(v for d, v in daily if d[:7] == end[:7])
    return sum(monthly[x] for x in months) + dec, 'partial'

def bucket_window(tickers, p, end):
    fw = [(t,) + fund_window(t, p, end) for t in tickers]
    counted = [(t, fl, st) for t, fl, st in fw if fl is not None]
    usable = [t for t in tickers if TF['funds'].get(t, {}).get('daily')]
    if not counted: return {'flow': None, 'status': 'na', 'latest': None}
    partial = len(counted) < len(usable) or any(st == 'partial' for _, _, st in counted)
    lat = [max(d for d, _ in TF['funds'][t]['daily']) for t, _, _ in counted]
    return {'flow': sum(fl for _, fl, _ in counted), 'status': 'partial' if partial else 'ok', 'latest': min(lat), 'counted': [t for t, _, _ in counted]}

def fmt_usd(x):
    if x is None: return 'n/a'
    a = abs(x); sg = '+' if x > 0 else '-' if x < 0 else ''
    if a >= 1e9: return f'{sg}${a/1e9:.2f}B'
    if a >= 1e6: return f'{sg}${a/1e6:.0f}M'
    return '$0' if a == 0 else f'{sg}${a/1e3:.0f}K'

def build_tables(end=None):
    end = end or TF['latestFlowDate']
    groups = {}
    for g, buckets in TF['groups'].items():
        rows = []
        for k, tickers in buckets.items():
            wins = {p[0]: bucket_window(tickers, p, end) for p in PERIODS}
            rows.append({'id': k, 'label': LABELS[g][k], 'tickers': tickers, 'wins': wins})
        groups[g] = rows
    cross = []
    defs = [('stocks', 'Stocks (all equity buckets)', [r for r in groups['equity']]),
            ('bonds', 'Bonds (bond buckets excl. cash)', [r for r in groups['bond'] if r['id'] != 'cash']),
            ('cash', 'Cash / T-bills', [r for r in groups['bond'] if r['id'] == 'cash'])]
    for cid, lab, rs in defs:
        wins = {}
        for p in PERIODS:
            vals = [r['wins'][p[0]] for r in rs if r['wins'][p[0]]['flow'] is not None]
            if not vals: wins[p[0]] = {'flow': None, 'status': 'na'}; continue
            wins[p[0]] = {'flow': sum(v['flow'] for v in vals), 'status': 'partial' if len(vals) < len(rs) or any(v['status'] == 'partial' for v in vals) else 'ok'}
        cross.append({'id': cid, 'label': lab, 'wins': wins})
    return {'end': end, 'starts': {p[0]: shift(end, p[1], p[2]) for p in PERIODS}, 'groups': groups, 'cross': cross}

if __name__ == '__main__':
    T = build_tables()
    print('end', T['end'], T['starts'])
    for name, rows in [('cross', T['cross'])] + list(T['groups'].items()):
        print('==', name)
        for r in rows:
            print(f"{r['id']:10s}", '  '.join(f"{p}:{fmt_usd(r['wins'][p]['flow'])}{'*' if r['wins'][p]['status']=='partial' else ''}" for p in TREND_ORDER))
