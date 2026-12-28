"""Builds data/bond.json for the Bond market tab. Run: python3 pipeline/build_bond.py
Sources (all fetched here unless marked 'entered'):
 - BIS Debt Securities Statistics (SDMX flow WS_NA_SEC_DSS), 2026-Q2: total debt securities issued by residents, all sectors, all maturities, USD
 - SIFMA Research Quarterly Fixed Income Outstanding 2Q26 (entered from the PDF; UST, corporates, munis)
 - Federal Reserve Z.1 via FRED GSEMPUQ027S (agency + GSE-backed securities, MBS pools + GSE debt)
 - SEBI corporate bonds outstanding Oct 2026 (entered; reported in Mint / SEBI chairman address) + Yahoo INR=X for FX
 - US Treasury daily par yield curve (home.treasury.gov), FRED T10Y2Y/T10Y3M/DFEDTARU/DFEDTARL/IORB/SOFR/DFF, Federal Reserve FOMC statement"""
import requests, pandas as pd, io, json, os, datetime as dt
import yfinance as yf
H={'User-Agent':'Mozilla/5.0 (market-dashboard research)'}
OUT=os.path.join(os.path.dirname(__file__),'..','data','bond.json')
def get(u,**k): r=requests.get(u,headers=H,timeout=180,**k); r.raise_for_status(); return r
# ---------- BIS ----------
raw=open(os.environ["BIS_CACHE"]).read() if os.environ.get("BIS_CACHE") else get("https://stats.bis.org/api/v2/data/dataflow/BIS/WS_NA_SEC_DSS/1.0/*?lastNObservations=1&format=csv").text
d=pd.read_csv(io.StringIO(raw),low_memory=False)
base=d[(d.INSTR_ASSET=='F3')&(d.ACCOUNTING_ENTRY=='L')&(d.COUNTERPART_AREA=='XW')&(d.CUST_BREAKDOWN=='_T')&(d.UNIT_MEASURE=='USD')&(d.CURRENCY_DENOM=='_T')&(d.STO=='LE')&(d.CONSOLIDATION=='N')]
tot=base[(base.REF_SECTOR=='S1')&(base.MATURITY=='T')]
VAL_PREF={'N':0,'F':1,'M':2}
pick={}
for r in tot.itertuples():
    if r.VALUATION not in VAL_PREF: continue
    k=r.REF_AREA
    if k not in pick or VAL_PREF[r.VALUATION]<VAL_PREF[pick[k]['val']]: pick[k]={'usd_b':float(r.OBS_VALUE),'val':r.VALUATION,'period':r.TIME_PERIOD}
EURO=['AT','BE','BG','CY','EE','FI','FR','DE','GR','IE','IT','LV','LT','LU','MT','NL','PT','SK','SI','ES','HR']
NAMES={'CA':'Canada','BR':'Brazil','KR':'South Korea','AU':'Australia','MX':'Mexico','CH':'Switzerland','SE':'Sweden','SG':'Singapore','DK':'Denmark','PL':'Poland','ID':'Indonesia','MY':'Malaysia','NO':'Norway','ZA':'South Africa','CZ':'Czechia','TR':'Turkey','AR':'Argentina','CL':'Chile','HU':'Hungary','PE':'Peru','HK':'Hong Kong','RO':'Romania'}
core={k:pick[k] for k in ['US','CN','JP','GB','U2']}
row=[(k,v) for k,v in pick.items() if k not in core and k not in EURO]
row_total=sum(v['usd_b'] for _,v in row)
row_list=sorted([{'code':k,'name':NAMES.get(k,k),'usd_b':round(v['usd_b'],1),'valuation':{'N':'nominal','F':'face','M':'market'}[v['val']]} for k,v in row],key=lambda x:-x['usd_b'])
period=core['US']['period']
# India: BIS DSS has general-government securities only (face value, USD)
ind=base[(base.REF_AREA=='IN')&(base.VALUATION=='F')]
ind_lt=float(ind[(ind.REF_SECTOR=='S13')&(ind.MATURITY=='L')].OBS_VALUE.iloc[0]); ind_st=float(ind[(ind.REF_SECTOR=='S1311')&(ind.MATURITY=='S')].OBS_VALUE.iloc[0])
ind_inr=float(d[(d.REF_AREA=='IN')&(d.REF_SECTOR=='S13')&(d.MATURITY=='L')&(d.UNIT_MEASURE=='INR')&(d.VALUATION=='F')].OBS_VALUE.iloc[0])
fx=yf.download('INR=X',start='2026-10-25',end='2026-11-03',progress=False,auto_adjust=True)['Close'].dropna()
inr=float(fx.loc[:'2026-10-30'].iloc[-1].iloc[0]); inr_date=str(fx.loc[:'2026-10-30'].index[-1].date())
SEBI_CORP_INR_T=61.95
ind_corp=SEBI_CORP_INR_T*1e3/inr   # USD billions (₹ trillion -> ₹ billion -> USD)
india={'govt_usd_b':round(ind_lt+ind_st,1),'govt_lt_usd_b':round(ind_lt,1),'govt_st_usd_b':round(ind_st,1),'govt_inr_t':round(ind_inr/1e3,1),'corp_usd_b':round(ind_corp,1),'corp_inr_t':SEBI_CORP_INR_T,'inrusd':round(inr,3),'inr_date':inr_date,
 'total_usd_b':round(ind_lt+ind_st+ind_corp,1)}
# ---------- US breakdown ----------
def fred(s,start):
    x=pd.read_csv(io.StringIO(get(f'https://fred.stlouisfed.org/graph/fredgraph.csv?id={s}&cosd={start}').text),index_col=0,na_values='.').dropna(); return x.iloc[:,0]
z1=fred('GSEMPUQ027S','2025-01-01'); z1_q2=float(z1.loc['2026-04-01'])/1e3  # USD millions -> billions; obs dated 2026-04-01 = quarter ending 2026-06-30
SIFMA={'ust':31082.2,'corp':12131.1,'muni':4541.1,'agency_debt':2233.5,'cp':1413.0,'total_ex_mbs_abs':51400.9}
us_total=core['US']['usd_b']
named=SIFMA['ust']+SIFMA['corp']+SIFMA['muni']+z1_q2
us={'bis_total_usd_b':round(us_total,1),'ust':SIFMA['ust'],'corp':SIFMA['corp'],'muni':SIFMA['muni'],'agency_mbs_gse':round(z1_q2,1),'other_residual':round(us_total-named,1),'named_sum':round(named,1),
 'sifma_agency_debt_note':SIFMA['agency_debt'],'sifma_cp_note':SIFMA['cp'],'z1_q3_agency':round(float(z1.loc['2026-07-01'])/1e3,1)}
assert us['other_residual']>0
sizes=[('us_tsy','US - Treasuries',us['ust']),('us_mbs','US - Agency MBS & GSE debt',us['agency_mbs_gse']),('us_corp','US - Corporate bonds',us['corp']),('us_muni','US - Municipal bonds',us['muni']),('us_other','US - Other (ABS, CP, non-agency MBS…)',us['other_residual']),
 ('cn','China - Bond Market',core['CN']['usd_b']),('eu','Euro area - Bond Market',core['U2']['usd_b']),('jp','Japan - Bond Market',core['JP']['usd_b']),('uk','UK - Bond Market',core['GB']['usd_b']),('in','India - Bond Market',india['total_usd_b']),
 ('row','Rest of world - Bond Market',row_total)]
total=sum(v for _,_,v in sizes)
# ---------- yields ----------
yc=pd.concat([pd.read_csv(io.StringIO(get(f"https://home.treasury.gov/resource-center/data-chart-center/interest-rates/daily-treasury-rates.csv/{y}/all?type=daily_treasury_yield_curve&field_tdr_date_value={y}&page&_format=csv").text)) for y in (2025,2026)])
yc['Date']=pd.to_datetime(yc['Date'],format='%m/%d/%Y'); yc=yc.sort_values('Date')
cols={'3 Mo':'m3','1 Yr':'y1','2 Yr':'y2','5 Yr':'y5','7 Yr':'y7','10 Yr':'y10','20 Yr':'y20','30 Yr':'y30'}
yh=[]
for _,r in yc.iterrows():
    yh.append({'d':r['Date'].strftime('%Y-%m-%d'),**{v:(None if pd.isna(r[k]) else float(r[k])) for k,v in cols.items()}})
fr={s:fred(s,'2025-01-01') for s in ['T10Y2Y','T10Y3M','DFEDTARU','DFEDTARL','IORB','SOFR','DFF']}
# cross-check Treasury.gov par yields vs FRED spreads
chk=[]
for x in yh[-250:]:
    d_=x['d']
    if d_ in fr['T10Y2Y'].index and x['y10'] is not None and x['y2'] is not None: chk.append(abs((x['y10']-x['y2'])-float(fr['T10Y2Y'][d_]))<0.0051)
chk3=[abs((x['y10']-x['m3'])-float(fr['T10Y3M'][x['d']]))<0.0051 for x in yh[-250:] if x['d'] in fr['T10Y3M'].index and x['m3'] is not None and x['y10'] is not None]
bond={'generated_utc':dt.datetime.now(dt.timezone.utc).isoformat(timespec='seconds'),
 'bis':{'period':period,'asOf':'2026-06-30','url':'https://data.bis.org/topics/DSS/tables-and-dashboards/BIS,SEC_C1,1.0','api':'https://stats.bis.org/api/v2/data/dataflow/BIS/WS_NA_SEC_DSS/1.0','core':{k:{'usd_b':round(v['usd_b'],1),'valuation':v['val']} for k,v in core.items()},'row':row_list,'row_total':round(row_total,1),'row_n':len(row_list),
   'euro_members_excluded_from_row':EURO,'note':'Total debt securities issued by residents (government, financial and non-financial corporations), all maturities, all currencies, nominal value where reported, else face value, else market value (see valuation per country).'},
 'india':india,
 'us':us,'sifma':{**SIFMA,'asOf':'2026-06-30','published':'2026-09-15','url':'https://www.sifma.org/research/statistics/research-quarterly-fixed-income-outstanding','pdf':'https://www.sifma.org/wp-content/uploads/2026/06/SIFMA-Research-Quarterly-Fixed-Income-O-2Q26.pdf'},
 'z1':{'series':'GSEMPUQ027S','url':'https://fred.stlouisfed.org/series/GSEMPUQ027S','q2_2026_usd_b':round(z1_q2,1),'q3_2026_usd_b':us['z1_q3_agency'],'note':'Z.1 Financial Accounts, released 10 Dec 2026; level at 30 Jun 2026 used to match the BIS quarter.'},
 'sizes':[{'id':i,'label':l,'usd_b':round(v,1)} for i,l,v in sizes],'total_usd_b':round(total,1),
 'yields':{'history':yh,'source':'https://home.treasury.gov/resource-center/data-chart-center/interest-rates/pages/xml?data=daily_treasury_yield_curve','fred':{s:[[str(i),float(v)] for i,v in x.loc['2025-06-01':].items()] for s,x in fr.items()},
   'crossCheck':{'t10y2y_days_checked':len(chk),'t10y2y_all_match':bool(all(chk)),'t10y3m_days_checked':len(chk3),'t10y3m_all_match':bool(all(chk3))}},
 'fomc':{'date':'2026-12-09','decision':'Raised the target range for the federal funds rate by 1/4 percentage point to 4 to 4-1/4 percent','vote':'12-0','iorb':4.15,'standingRepo':4.25,'rrp':4.0,'primaryCredit':4.25,'effective':'2026-12-10',
   'prior_range':'3-3/4 to 4 percent','statement_url':'https://www.federalreserve.gov/newsevents/pressreleases/monetary20261209a.htm','implementation_url':'https://www.newyorkfed.org/medialibrary/media/markets/fomc-statement-20261209.pdf'}}
json.dump(bond,open(OUT,'w'),indent=1); print('wrote',OUT)
print(json.dumps({'sizes':bond['sizes'],'total':bond['total_usd_b'],'india':india,'us':us,'yields_last':yh[-3:],'crossCheck':bond['yields']['crossCheck']},indent=1))
