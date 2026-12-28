"""Builds data/snapshot.json for the dashboard. Run manually: python3 pipeline/build_snapshot.py
Sources: WFE Focus (exchange market caps), LSE Main Market factsheet (UK), Nasdaq.com screener + Wikipedia
(S&P 500 / Nasdaq-100 constituents) for the US split, FRED (GDP, money funds), IMF WEO (GDP), Yahoo (FX/index base closes)."""
import requests, pandas as pd, io, re, json, datetime as dt, os, sys
import yfinance as yf
H={'User-Agent':'Mozilla/5.0 (market-dashboard research)','Accept':'*/*'}
OUT=os.path.join(os.path.dirname(__file__),'..','data','snapshot.json')
now=dt.datetime.now(dt.timezone.utc)
def get(u,headers=None): r=requests.get(u,headers=headers or H,timeout=90); r.raise_for_status(); return r

# ---------- WFE ----------
WFE_URL='https://focus.world-exchanges.org/issue/december-2026/market-statistics'
t=pd.read_html(io.StringIO(get(WFE_URL).text))[0]
months=[c for c in t.columns if re.fullmatch(r"[A-Z][a-z]{2,3}'\d\d",str(c))]
last=months[-1]
t=t[t['Exchange Name'].notna() & ~t['Exchange Name'].astype(str).str.contains('Total|Note|^Americas$|^APAC$|^EMEA$',regex=True)]
for m in months: t[m]=pd.to_numeric(t[m].astype(str).str.replace(',',''),errors='coerce')
wfe={r['Exchange Name']:{m:(None if pd.isna(r[m]) else round(float(r[m]),2)) for m in months} for _,r in t.iterrows()}
WFE_AS_OF='2026-10-30'  # last trading day of Oct'26 (month-end values)

# ---------- LSE (UK companies, Main Market) ----------
LSE_URL='https://docs.londonstockexchange.com/reports/main-market/Main%20Market%20factsheet%20October%202026.xlsx'
x=pd.read_excel(io.BytesIO(get(LSE_URL).content),sheet_name='Summary',header=None)
row=x[x[1].astype(str).str.strip()=='2026'].iloc[0]
uk_gbp_m=float(row[6]); intl_gbp_m=float(row[8])
fxb=yf.download(['GBPUSD=X'],start='2026-10-26',end='2026-11-03',progress=False,auto_adjust=True)['Close']
gbpusd=float(fxb.loc[:'2026-10-30'].dropna().iloc[-1].iloc[0])
uk_usd_m=uk_gbp_m*gbpusd

# ---------- US split ----------
sp=pd.read_html(io.StringIO(get('https://en.wikipedia.org/wiki/List_of_S%26P_500_companies').text))[0]
spset=set(sp.Symbol.str.replace('.','/',regex=False))
NDX_URL='https://api.nasdaq.com/api/quote/list-type/nasdaq100'
ndx=set(r['symbol'].replace('.','/') for r in get(NDX_URL,headers={**H,'Accept':'application/json'}).json()['data']['data']['rows'])
fr=[]
for ex in ['nasdaq','nyse','amex']:
    j=get(f'https://api.nasdaq.com/api/screener/stocks?tableonly=true&download=true&exchange={ex}',headers={**H,'Accept':'application/json'}).json()
    d=pd.DataFrame(j['data']['rows']); d['exch']=ex; fr.append(d)
d=pd.concat(fr,ignore_index=True); d['mc']=pd.to_numeric(d.marketCap,errors='coerce').fillna(0)
missing=sorted(spset-set(d.symbol))
for s in missing:  # S&P members not in the Nasdaq screener (e.g. Cboe-listed): yfinance market cap
    try:
        mc=float(yf.Ticker(s.replace('/','-')).fast_info['market_cap'])
        d.loc[len(d)]={'symbol':s,'name':sp.loc[sp.Symbol.str.replace('.','/',regex=False)==s,'Security'].iloc[0],'mc':mc,'exch':'other','country':'United States'}
    except Exception as e: print('miss',s,e)
bad=re.compile(r'preferred|depositary|warrant|\bunits?\b|\brights?\b|notes due|debenture|%|subordinated|perpetual',re.I)
d['inSP']=d.symbol.isin(spset); d['inNDX']=d.symbol.isin(ndx or set())
d=d[(~d.name.fillna('').str.contains(bad))|d.inSP]
d=d[(d.country=='United States')|d.inSP]
def norm(n):
    n=re.sub(r'\b(Class [A-Z]|Series [A-Z0-9]+|Common Stock|Capital Stock|Ordinary Shares?|Common Shares?)\b.*$','',str(n),flags=re.I)
    return re.sub(r'[^a-z0-9]','',n.lower())
d['co']=d.name.map(norm)
g=d.sort_values('mc',ascending=False).groupby('co').agg(sym=('symbol','first'),name=('name','first'),mc=('mc','first'),exch=('exch','first'),inSP=('inSP','max'),inNDX=('inNDX','max'))
g['bucket']=[('overlap' if e=='nasdaq' else 'sp_only') if s else ('nasdaq_only' if e=='nasdaq' else 'other') for e,s in zip(g.exch,g.inSP)]
clean=lambda n: re.sub(r'\s+(Class [A-Z]|Common Stock|Capital Stock|Ordinary Shares).*$','',str(n)).strip()
us={}
for b,gr in g.groupby('bucket'):
    gr=gr.sort_values('mc',ascending=False)
    us[b]={'usd_m':round(gr.mc.sum()/1e6,1),'companies':int(len(gr)),'top':[{'ticker':r.sym.replace('/','.'),'name':clean(r.name),'usd_b':round(r.mc/1e9,1)} for r in gr.head(8).itertuples()]}
_ix=yf.download('^IXIC',period='10d',progress=False)['Close'].dropna()
us_meta={'as_of':str(_ix.index[-1].date()),'note':'Nasdaq.com screener market caps reflect the previous US close',
 'sp500_members_matched':int(g.inSP.sum()),'sp500_total_usd_m':round(g[g.inSP].mc.sum()/1e6,1),
 'ndx_overlap_usd_m':round(g[g.inSP&g.inNDX].mc.sum()/1e6,1) if ndx else None,
 'ndx_members_matched':int(g.inNDX.sum()) if ndx else None,
 'nasdaq_listed_us_usd_m':round(g[g.exch=='nasdaq'].mc.sum()/1e6,1),'nyse_other_us_usd_m':round(g[g.exch!='nasdaq'].mc.sum()/1e6,1),
 'total_us_usd_m':round(g.mc.sum()/1e6,1),'missing_from_screener_filled_by_yfinance':missing}

# ---------- GDP ----------
def fred(s,start='2015-01-01'):
    x=pd.read_csv(io.StringIO(get(f'https://fred.stlouisfed.org/graph/fredgraph.csv?id={s}&cosd={start}').text),index_col=0,na_values='.').dropna()
    return x.iloc[:,0]
gdp=fred('GDP'); imf=get('https://www.imf.org/external/datamapper/api/v1/NGDPD?periods=2024,2025,2026').json()['values']['NGDPD']
mmf_r=fred('WRMFNS','2024-01-01'); 
gdp_block={'us_gdp_saar_usd_b':float(gdp.iloc[-1]),'us_gdp_quarter':str(gdp.index[-1]),'fred_series':'GDP',
 'imf':{k:{y:imf[k][y] for y in ('2024','2025','2026') if y in imf.get(k,{})} for k in ['USA','CHN','JPN','IND','GBR','DEU','WEOWORLD']}}

# ---------- base closes for live adjustment ----------
SL=json.load(open(os.path.join(os.path.dirname(__file__),'slices.json')))
syms=sorted({s[k] for s in SL for k in ('proxy','fx') if s.get(k)})
px=yf.download(syms,start='2026-10-20',progress=False,auto_adjust=True)['Close']
def close_on(sym,date):
    s=px[sym].loc[:date].dropna(); return (float(s.iloc[-1]),str(s.index[-1].date())) if len(s) else (None,None)

slices=[]
for s in SL:
    if s['source']=='wfe': base=sum(wfe[e][last] for e in s['exchanges']); bdate=WFE_AS_OF
    elif s['source']=='lse': base=uk_usd_m; bdate=WFE_AS_OF
    elif s['source']=='us': base=us[s['bucket']]['usd_m']; bdate=us_meta['as_of']
    o={**s,'base_usd_m':round(base,1),'base_date':bdate}
    if s['source']=='us':  # scale WFE official exchange totals by the split shares for the 'official' mode
        exch_tot=wfe['Nasdaq - US'][last] if s['bucket'] in('overlap','nasdaq_only') else wfe['NYSE'][last]
        share=us[s['bucket']]['usd_m']/(us_meta['nasdaq_listed_us_usd_m'] if s['bucket'] in('overlap','nasdaq_only') else us_meta['nyse_other_us_usd_m'])
        o['official_usd_m']=round(exch_tot*share,1)
    else: o['official_usd_m']=round(base,1)
    ref_date=WFE_AS_OF if s['source']!='us' else None
    if s.get('proxy'):
        if s['source']=='us':
            # base for US = previous close used by screener: last available close
            v,dd=float(px[s['proxy']].dropna().iloc[-1]),str(px[s['proxy']].dropna().index[-1].date()); o['proxy_base']=v; o['proxy_base_date']=dd
        else:
            o['proxy_base'],o['proxy_base_date']=close_on(s['proxy'],WFE_AS_OF)
    if s.get('fx'): o['fx_base'],o['fx_base_date']=close_on(s['fx'],WFE_AS_OF)
    slices.append(o)

used=set(e for s in SL if s['source']=='wfe' for e in s['exchanges'])
excluded={'BSE India Limited':'Same companies as NSE India (dual-listed); counted once via NSE'}
excluded['Nasdaq - US']='Replaced by the constituent-level US split'; excluded['NYSE']='Replaced by the constituent-level US split'
others={e:v[last] for e,v in wfe.items() if e not in used and e not in excluded and v[last]}
snap={'generated_utc':now.isoformat(timespec='seconds'),'wfe_month':last,'wfe_as_of':WFE_AS_OF,
 'sources':{'wfe':WFE_URL,'lse':LSE_URL,'nasdaq_screener':'https://www.nasdaq.com/market-activity/stocks/screener','sp500':'https://en.wikipedia.org/wiki/List_of_S%26P_500_companies','ndx':NDX_URL,'fred_gdp':'https://fred.stlouisfed.org/series/GDP','imf':'https://www.imf.org/external/datamapper/NGDPD@WEO','yahoo':'https://finance.yahoo.com'},
 'lse':{'uk_gbp_m':uk_gbp_m,'international_gbp_m':intl_gbp_m,'gbpusd':gbpusd,'uk_usd_m':round(uk_usd_m,1)},
 'slices':slices,'others':others,'excluded':excluded,'wfe_all':{e:v[last] for e,v in wfe.items()},'wfe_history':wfe,'months':months,
 'us_split':us,'us_meta':us_meta,'gdp':gdp_block,
 'mmf_retail_fred':{'series':'WRMFNS','points':[[str(i),float(v)] for i,v in mmf_r.items()]}}
os.makedirs(os.path.dirname(OUT),exist_ok=True); json.dump(snap,open(OUT,'w'),indent=1,default=float)
print('wrote',OUT,'slices',len(slices),'others',len(others), 'total official T',round((sum(s['official_usd_m'] for s in slices)+sum(others.values()))/1e6,2))
for s in slices: print(f"{s['label']:55s} {s['official_usd_m']/1e6:7.2f}  base {s['base_usd_m']/1e6:7.2f} {s.get('proxy')} {s.get('proxy_base')} {s.get('fx_base')}")
print(json.dumps(us_meta,indent=1))
