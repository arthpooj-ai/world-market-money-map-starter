"""Builds data/issuer_flows.json: daily ETF net flows from issuer shares-outstanding files.
Flow(date T) = (shares_T - shares_prev) * NAV_prev  -- identical to ETFIQ's convention (verified to the dollar on SPY, TLT).
Run: python3 pipeline/issuer_flows.py   Funds we cannot get a history for are listed as unavailable with the reason (never $0)."""
import json, os, io, re, sys, datetime as dt, requests, concurrent.futures as cf
sys.path.insert(0, os.path.dirname(__file__))
import issuer_lib as L
OUT=os.path.join(os.path.dirname(__file__),'..','data','issuer_flows.json')
IST=dt.timezone(dt.timedelta(hours=5,minutes=30))
KEEP_FROM='2026-11-25'
ISH={'IVV':239726,'SGOV':314116,'SHV':239466,'TLT':239454,'IEF':239456,'SHY':239452,'GOVT':239468,'AGG':239458,'TIP':239467,'LQD':239566,'HYG':239565,'EMB':239572,'IGOV':239830,'IAU':239561,
 'FXI':239536,'MCHI':239619,'EWY':239681,'EWU':239690,'INDA':239659,'EWJ':239665,'EWT':239686,'EZU':239644,'EWG':239650,'EWL':239685,'EWC':239615,'EWZ':239612,'EWA':239607,'EWH':239657,'EEM':239637,'EFA':239623}
SSGA=['SPY','BIL','GLD','JNK']
KRANE=['KWEB']
UNAVAIL={
 'QQQ':('Invesco','Invesco publishes only the current day shares outstanding, no history, so a daily change cannot be computed from the issuer'),
 'QQQM':('Invesco','Invesco publishes only the current day shares outstanding, no history'),
 'VOO':('Vanguard','Vanguard publishes no public daily shares-outstanding history'),'BND':('Vanguard','Vanguard publishes no public daily shares-outstanding history'),
 'BNDX':('Vanguard','Vanguard publishes no public daily shares-outstanding history'),'EDV':('Vanguard','Vanguard publishes no public daily shares-outstanding history'),
 'VGK':('Vanguard','Vanguard publishes no public daily shares-outstanding history'),
 'ASHR':('Xtrackers (DWS)','Not fetched: no stable public shares-outstanding history file'),
 'TFLO':('iShares','Portfolio id not located'),'IEUR':('iShares','Portfolio id not located'),'IEMG':('iShares','Portfolio id not located'),'KSA':('iShares','Portfolio id not located'),
}
def tail_rows(rows):
    fl=L.flows_from_rows(rows); out=[]
    for d,v in fl.items():
        if d<KEEP_FROM: continue
        if v is None: out.append({'d':d,'flow':None}); continue
        flow,sh,psh,pnav,pd_=v
        out.append({'d':d,'flow':flow,'shares':sh,'sharesPrev':psh,'navPrev':pnav,'prevDate':pd_})
    return out
def do(t):
    try:
        if t in ISH:
            rows=L.ishares_history(ISH[t])['rows']; src=f'https://www.blackrock.com/varnish-api/blk-one01-product-data/product-data/api/v1/get-fund-document?portfolioId={ISH[t]}&component=fundDownload'
            return t,{'issuer':'iShares / BlackRock','sourceName':'iShares Data Download workbook, "Historical" sheet (NAV per Share, Shares Outstanding)','source':src,'status':'ok','rows':tail_rows(rows),'latest':rows[-1][0]}
        if t in SSGA:
            rows=L.ssga_history(t)['rows']
            return t,{'issuer':'State Street (SSGA)','sourceName':'SSGA NAV history xlsx (Date, NAV, Shares Outstanding)','source':f'https://www.ssga.com/library-content/products/fund-data/etfs/us/navhist-us-en-{t.lower()}.xlsx','status':'ok','rows':tail_rows(rows),'latest':rows[-1][0]}
        if t in KRANE:
            days=[]; d=dt.date(2026,11,24)
            while d<=dt.date.today():
                if d.weekday()<5: days.append(d)
                d+=dt.timedelta(1)
            rows=[]
            for d in days:
                r=requests.get(f"https://kraneshares.com/csv/{d:%Y_%m_%d}_product_overview.csv",headers={'User-Agent':'Mozilla/5.0'},timeout=40)
                if r.status_code!=200: continue
                m=re.search(r'^'+t+r',"[^"]*",[^,]*,([\d.]+),"[\d,.]+","([\d,]+)"',r.text,flags=re.M)
                if m and 'Data as of '+d.isoformat() in r.text: rows.append((d.isoformat(),float(m.group(1)),float(m.group(2).replace(',',''))))
            return t,{'issuer':'KraneShares','sourceName':'KraneShares daily product overview CSV (NAV, Shares Outstanding)','source':'https://kraneshares.com/csv/YYYY_MM_DD_product_overview.csv','status':'ok','rows':tail_rows(rows),'latest':rows[-1][0] if rows else None}
    except Exception as e:
        return t,{'issuer':'?','status':'unavailable','reason':f'fetch failed: {e}','rows':[]}
if __name__=='__main__':
    tickers=list(ISH)+SSGA+KRANE
    funds={}
    with cf.ThreadPoolExecutor(6) as ex:
        for t,v in ex.map(do,tickers): funds[t]=v; print(t,v['status'],v.get('latest'),[ (r['d'],r['flow']) for r in v['rows'][-2:]],flush=True)
    for t,(iss,why) in UNAVAIL.items(): funds[t]={'issuer':iss,'status':'unavailable','reason':why,'rows':[]}
    # cross-check every overlapping fund-day against ETFIQ (ETFIQ publishes up to 1-2 sessions behind the issuers)
    ov=mm=0; asof=None
    for t,f in funds.items():
        if f['status']!='ok': continue
        try:
            ej=requests.get(f"https://etfiq.com/data/flows/funds/{t.lower()}.json",headers={'User-Agent':'Mozilla/5.0'},timeout=40).json()
        except Exception: continue
        asof=max(asof or '',ej.get('asOf') or '')
        ed={x['d']:x['flow'] for x in ej.get('daily',[])}
        for r in f['rows']:
            if r['d'] in ed and r['flow'] is not None and ed[r['d']] is not None:
                ov+=1; mm+= abs(ed[r['d']]-r['flow'])>max(1,abs(r['flow'])*0.002)
    now=dt.datetime.now(IST)
    out={'fetchedAt':now.isoformat(timespec='seconds'),'fetchedAtIST':now.strftime('%-d %b %Y, %H:%M IST'),
      'convention':'Flow(date T) = (shares outstanding on T - shares outstanding on previous trading day) x NAV on previous trading day. Identical to ETFIQ (flow date T uses navDate T-1); checked to the dollar against ETFIQ for SPY and TLT.',
      'etfiqCrossCheck':{'overlappingFundDays':ov,'mismatches':int(mm),'etfiqAsOf':asof,'url':'https://etfiq.com/data/flows/funds/{ticker}.json'},
      'funds':funds}
    json.dump(out,open(OUT,'w'),indent=1); print('wrote',OUT)
