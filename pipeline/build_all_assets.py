"""Adds commodity and foreign-government-bond ETFs to data/flows_tf.json (existing funds untouched),
defines the all-asset bucket groups, and builds data/cash_sources.json from FRED + ICI.
flow(T) = (shares_T - shares_prev) x NAV_prev, same convention as ETFIQ."""
import json, os, sys, io, datetime as dt, requests
sys.path.insert(0, os.path.dirname(__file__))
import issuer_lib as L

ROOT = os.path.join(os.path.dirname(__file__), '..')
FP = os.path.join(ROOT, 'data', 'flows_tf.json')
TF = json.load(open(FP))
UA = {'User-Agent': 'Mozilla/5.0'}
NEW = ['GLD', 'IAU', 'SLV', 'USO', 'DBC', 'PDBC', 'GSG', 'BWX']
ISH = {'IAU': 239561, 'SLV': 239855, 'GSG': 239757}
SSGA = ['GLD', 'BWX']
log = []

def issuer_rows(t):
    try:
        if t in ISH: return L.ishares_history(ISH[t])['rows']
        if t in SSGA: return L.ssga_history(t)['rows']
    except Exception as e:
        log.append(f'{t} issuer failed: {str(e)[:100]}')
    return None

def aum(t):
    try:
        import yfinance as yf
        return yf.Ticker(t).info.get('totalAssets')
    except Exception:
        return None

issuer_latest = {}
for t in NEW:
    try:
        j = requests.get(f'https://etfiq.com/data/flows/funds/{t.lower()}.json', headers=UA, timeout=40).json()
    except Exception as e:
        TF['funds'][t] = {'status': 'unavailable', 'reason': f'ETFIQ fetch failed: {e}'}; log.append(f'{t} ETFIQ failed'); continue
    daily = {x['d']: x['flow'] for x in (j.get('daily') or []) if x.get('flow') is not None}
    span = {x['d']: x.get('spanDays') for x in (j.get('daily') or []) if (x.get('spanDays') or 1) > 1}
    monthly = {x['m']: x['flow'] for x in (j.get('monthly') or []) if x.get('flow') is not None}
    asof = max(daily) if daily else None
    ext = []; mism = 0; checked = 0
    rows = issuer_rows(t)
    if rows:
        fl = L.flows_from_rows(rows)
        issuer_latest[t] = rows[-1][0]
        for d in sorted(set(fl) & set(daily)):
            if fl[d] is not None: checked += 1; mism += abs(fl[d][0] - daily[d]) >= 2
        if asof:
            for d in sorted(fl):
                if d > asof and fl[d] is not None: daily[d] = fl[d][0]; ext.append(d)
    TF['funds'][t] = {'status': 'ok', 'name': j.get('name'), 'coverage': j.get('coverage'), 'etfiqAsOf': j.get('asOf'), 'daily': sorted(daily.items()), 'span': span,
                      'dailyFrom': min(daily) if daily else None, 'latest': max(daily) if daily else None, 'issuerExt': ext, 'monthly': sorted(monthly.items()),
                      'monthlyFrom': min(monthly) if monthly else None, 'aum': aum(t), 'issuerErr': None}
    f = TF['funds'][t]
    log.append(f"{t} {f['coverage']} etfiq {f['etfiqAsOf']} dailyFrom {f['dailyFrom']} latest {f['latest']} ext {ext} monthlyFrom {f['monthlyFrom']} ({len(monthly)} months) issuerLatest {issuer_latest.get(t)} crosscheck {checked-mism}/{checked} aum {f['aum']}")

ALLA = {
    'us_eq': ['SPY', 'IVV', 'VOO', 'QQQ', 'QQQM', 'DIA'],
    'intl_eq': ['EFA', 'EZU', 'EWJ', 'EWU', 'EEM', 'IEMG', 'MCHI', 'FXI', 'KWEB', 'INDA', 'EWY', 'EWT'],
    'us_tsy': ['SHY', 'IEF', 'TLT'],
    'us_credit': ['AGG', 'LQD', 'HYG', 'JNK', 'TIP'],
    'foreign_gov': ['IGOV', 'BWX', 'EMB'],
    'cash': ['BIL', 'SGOV', 'SHV'],
    'cmdty_metals': ['GLD', 'IAU', 'SLV'],
    'cmdty_broad': ['USO', 'DBC', 'PDBC', 'GSG'],
}
TF['groups']['all'] = ALLA
TF['allAssetsBuiltAtUtc'] = dt.datetime.now(dt.timezone.utc).isoformat(timespec='seconds')
TF['newFundIssuerLatest'] = issuer_latest
json.dump(TF, open(FP, 'w'), separators=(',', ':'))
print('\n'.join(log))

# ---------- FRED + ICI cash pools ----------
def fred(sid):
    r = requests.get(f'https://fred.stlouisfed.org/graph/fredgraph.csv?id={sid}', headers=UA, timeout=60); r.raise_for_status()
    out = []
    for ln in r.text.strip().splitlines()[1:]:
        d, v = ln.split(',')[:2]
        if v not in ('', '.'): out.append([d, float(v)])
    return out

series = {}
for sid in ['DPSACBW027SBOG', 'WRMFNS', 'MMMFFAQ027S', 'M2SL', 'PMSAVE', 'FDHBFIN']:
    try:
        s = fred(sid); series[sid] = s; print(sid, len(s), s[0], s[-1])
    except Exception as e:
        series[sid] = None; print(sid, 'FAILED', e)

ici = json.load(open(os.path.join(ROOT, 'data', 'ici.json')))
meta = {
    'DPSACBW027SBOG': {'name': 'Deposits, all commercial banks (Fed H.8)', 'unit': 'USD billions, NSA, week average', 'cadence': 'weekly', 'scale': 1e9, 'source': 'Board of Governors of the Federal Reserve System (US), H.8 via FRED', 'url': 'https://fred.stlouisfed.org/series/DPSACBW027SBOG', 'kind': 'level_change'},
    'WRMFNS': {'name': 'Retail money market funds (Fed H.6 / ICI)', 'unit': 'USD billions, NSA, weekly', 'cadence': 'weekly', 'scale': 1e9, 'source': 'Board of Governors of the Federal Reserve System (US) via FRED', 'url': 'https://fred.stlouisfed.org/series/WRMFNS', 'kind': 'level_change'},
    'MMMFFAQ027S': {'name': 'Money market fund shares, all sectors (Fed Z.1)', 'unit': 'USD millions, quarterly', 'cadence': 'quarterly', 'scale': 1e6, 'source': 'Federal Reserve Z.1 Financial Accounts via FRED', 'url': 'https://fred.stlouisfed.org/series/MMMFFAQ027S', 'kind': 'level_change'},
    'M2SL': {'name': 'M2 money stock (Fed H.6)', 'unit': 'USD billions, SA, monthly', 'cadence': 'monthly', 'scale': 1e9, 'source': 'Board of Governors of the Federal Reserve System (US), H.6 via FRED', 'url': 'https://fred.stlouisfed.org/series/M2SL', 'kind': 'level_change'},
    'PMSAVE': {'name': 'Personal saving (BEA)', 'unit': 'USD billions, SAAR, monthly', 'cadence': 'monthly', 'scale': 1e9, 'source': 'US Bureau of Economic Analysis via FRED', 'url': 'https://fred.stlouisfed.org/series/PMSAVE', 'kind': 'saar_flow'},
    'FDHBFIN': {'name': 'Federal debt held by foreign and international investors (Fed Z.1)', 'unit': 'USD billions, quarterly', 'cadence': 'quarterly', 'scale': 1e9, 'source': 'Federal Reserve Z.1 Financial Accounts via FRED', 'url': 'https://fred.stlouisfed.org/series/FDHBFIN', 'kind': 'level_change'},
}
out = {'builtAtUtc': dt.datetime.now(dt.timezone.utc).isoformat(timespec='seconds'),
       'series': {k: {'meta': meta[k], 'obs': v, 'latest': v[-1][0] if v else None} for k, v in series.items()},
       'ici': {'release_date': ici['release_date'], 'url': ici['url'], 'source': ici['source'], 'weeks': ici['weeks']}}
json.dump(out, open(os.path.join(ROOT, 'data', 'cash_sources.json'), 'w'), separators=(',', ':'))
print('wrote cash_sources.json')
