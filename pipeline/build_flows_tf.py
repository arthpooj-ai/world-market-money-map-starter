"""Builds data/flows_tf.json: per-fund daily + monthly net flows (ETFIQ) extended with issuer shares-outstanding flows, plus current AUM (Yahoo)."""
import json, os, sys, datetime as dt, requests, concurrent.futures as cf
sys.path.insert(0, os.path.dirname(__file__))
import issuer_lib as L
EQ = {'us_large': ['SPY', 'IVV', 'VOO'], 'us_tech': ['QQQ', 'QQQM'], 'us_dow': ['DIA'], 'dev_exus': ['EFA'], 'europe': ['EZU'], 'japan': ['EWJ'], 'uk': ['EWU'],
      'em': ['EEM', 'IEMG'], 'china': ['MCHI', 'FXI', 'KWEB'], 'india': ['INDA'], 'korea': ['EWY'], 'taiwan': ['EWT']}
SECT = {t: [t] for t in 'XLK XLF XLE XLV XLI XLY XLP XLU XLB XLRE XLC'.split()}
BD = {'cash': ['BIL', 'SGOV', 'SHV'], 'short_tsy': ['SHY'], 'int_tsy': ['IEF'], 'long_tsy': ['TLT'], 'agg': ['AGG'], 'ig': ['LQD'], 'hy': ['HYG', 'JNK'], 'tips': ['TIP'], 'intl_em': ['EMB', 'IGOV', 'BNDX']}
ALL = sorted({t for g in (EQ, SECT, BD) for v in g.values() for t in v})
ISH = {'IVV': 239726, 'SGOV': 314116, 'SHV': 239466, 'TLT': 239454, 'IEF': 239456, 'SHY': 239452, 'AGG': 239458, 'TIP': 239467, 'LQD': 239566, 'HYG': 239565, 'EMB': 239572, 'IGOV': 239830,
       'FXI': 239536, 'MCHI': 239619, 'EWY': 239681, 'EWU': 239690, 'INDA': 239659, 'EWJ': 239665, 'EWT': 239686, 'EZU': 239644, 'EEM': 239637, 'EFA': 239623}
SSGA = ['SPY', 'BIL', 'JNK', 'DIA'] + list(SECT)
UA = {'User-Agent': 'Mozilla/5.0'}
cache = json.load(open('/tmp/ret/etfiq_all.json')) if os.path.exists('/tmp/ret/etfiq_all.json') else {}

def etfiq(t):
    if t in cache: return cache[t]
    r = requests.get(f'https://etfiq.com/data/flows/funds/{t.lower()}.json', headers=UA, timeout=40); r.raise_for_status(); return r.json()

def issuer(t):
    try:
        if t in ISH: rows = L.ishares_history(ISH[t])['rows']
        elif t in SSGA: rows = L.ssga_history(t)['rows']
        else: return t, None
        fl = L.flows_from_rows(rows)
        return t, {d: (v[0] if v else None) for d, v in fl.items()}
    except Exception as e:
        return t, {'err': str(e)[:120]}

def aum(t):
    try:
        import yfinance as yf
        return t, yf.Ticker(t).info.get('totalAssets')
    except Exception: return t, None

with cf.ThreadPoolExecutor(6) as ex:
    iss = dict(ex.map(issuer, ALL)); aums = dict(ex.map(aum, ALL))
funds = {}
for t in ALL:
    try: j = etfiq(t)
    except Exception as e: funds[t] = {'status': 'unavailable', 'reason': f'ETFIQ fetch failed: {e}'}; continue
    daily = {x['d']: x['flow'] for x in (j.get('daily') or []) if x.get('flow') is not None}
    span = {x['d']: x.get('spanDays') for x in (j.get('daily') or []) if (x.get('spanDays') or 1) > 1}
    monthly = {x['m']: x['flow'] for x in (j.get('monthly') or []) if x.get('flow') is not None}
    asof = max(daily) if daily else None
    ext = []
    ii = iss.get(t)
    if isinstance(ii, dict) and 'err' not in ii and asof:
        for d in sorted(ii):
            if d > asof and ii[d] is not None: daily[d] = ii[d]; ext.append(d)
    funds[t] = {'status': 'ok', 'name': j.get('name'), 'coverage': j.get('coverage'), 'etfiqAsOf': j.get('asOf'), 'daily': sorted(daily.items()), 'span': span,
                'dailyFrom': min(daily) if daily else None, 'latest': max(daily) if daily else None, 'issuerExt': ext, 'monthly': sorted(monthly.items()),
                'monthlyFrom': min(monthly) if monthly else None, 'aum': aums.get(t), 'issuerErr': ii.get('err') if isinstance(ii, dict) else None}
latest = max(f['latest'] for f in funds.values() if f.get('latest'))
out = {'builtAtUtc': dt.datetime.now(dt.timezone.utc).isoformat(timespec='seconds'), 'latestFlowDate': latest, 'groups': {'equity': EQ, 'sectors': SECT, 'bond': BD}, 'funds': funds,
       'sources': {'etfiq': 'https://etfiq.com/data/flows/funds/{ticker}.json', 'issuer': 'iShares Data Download / SSGA navhist: flow = (shares_T - shares_prev) x NAV_prev', 'aum': 'Yahoo Finance totalAssets (yfinance)'}}
json.dump(out, open(os.path.join(os.path.dirname(__file__), '..', 'data', 'flows_tf.json'), 'w'), separators=(',', ':'))
print('latest', latest)
for t, f in funds.items(): print(t, f.get('coverage'), f.get('dailyFrom'), f.get('latest'), 'ext', f.get('issuerExt'), 'm', f.get('monthlyFrom'), 'aum', f.get('aum'), f.get('issuerErr') or '')
