"""Build data/returns.json: adjusted closes (dividends reinvested) for bond and equity ETFs, and Treasury yields back ~3.2 years."""
import json, io, datetime as dt, requests, pandas as pd, yfinance as yf
UA = {'User-Agent': 'Mozilla/5.0'}
EQ = ['SPY','QQQ','DIA','EFA','EEM','MCHI','INDA','EWJ','EWU','EZU','EWY']
BD = ['AGG','SHY','IEF','TLT','TIP','LQD','HYG','BNDX','EMB']
px = yf.download(EQ + BD, period='4y', interval='1d', auto_adjust=True, progress=False)['Close']
px.index = pd.to_datetime(px.index).date
# Drop today's bar while the US session is still open (before 16:30 New York time): it is an intraday price, not a close.
from zoneinfo import ZoneInfo
now = dt.datetime.now(ZoneInfo('America/New_York'))
if now.hour * 60 + now.minute < 16 * 60 + 30: px = px[[d < now.date() for d in px.index]]
series, missing = {}, {}
for t in EQ + BD:
    s = px[t].dropna() if t in px else pd.Series(dtype=float)
    if s.empty: missing[t] = 'yfinance returned no data'
    series[t] = [[d.isoformat(), round(float(v), 4)] for d, v in s.items()]
# Treasury par yield curve for 2023..current year (official)
rows = {}
yr = dt.date.today().year
for y in range(yr - 4, yr + 1):
    u = f'https://home.treasury.gov/resource-center/data-chart-center/interest-rates/daily-treasury-rates.csv/{y}/all?type=daily_treasury_yield_curve&field_tdr_date_value={y}&page&_format=csv'
    r = requests.get(u, headers=UA, timeout=60); r.raise_for_status()
    df = pd.read_csv(io.StringIO(r.text))
    for _, x in df.iterrows():
        d = dt.datetime.strptime(x['Date'], '%m/%d/%Y').date().isoformat()
        g = lambda c: None if pd.isna(x.get(c)) else float(x[c])
        rows[d] = {'d': d, 'y2': g('2 Yr'), 'y10': g('10 Yr'), 'y30': g('30 Yr')}
yld = [rows[k] for k in sorted(rows)]
last = max(v[-1][0] for v in series.values() if v)
out = {'asOf': last, 'builtAtUtc': dt.datetime.utcnow().isoformat(timespec='seconds'), 'source': 'Yahoo Finance via yfinance, daily adjusted close (auto_adjust=True, dividends and splits reinvested)',
       'yieldSource': 'US Treasury daily par yield curve (Treasury.gov)', 'yieldAsOf': yld[-1]['d'], 'series': series, 'missing': missing, 'yields': yld}
json.dump(out, open('data/returns.json', 'w'), separators=(',', ':'))
print('asOf', last, 'yieldAsOf', yld[-1]['d'], 'first yield', yld[0]['d'], 'missing', missing)
for t in EQ + BD: print(t, len(series[t]), series[t][0][0] if series[t] else None, series[t][-1][0] if series[t] else None)
