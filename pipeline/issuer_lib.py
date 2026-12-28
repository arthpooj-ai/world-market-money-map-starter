"""Issuer shares-outstanding helpers (iShares/BlackRock). Flow = (shares_T - shares_prev) * NAV_prev  (matches ETFIQ's convention)."""
import requests, re, datetime as dt
UA='Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/131 Safari/537.36'
def ishares_xml(pid, tries=3):
    u=(f"https://www.blackrock.com/varnish-api/blk-one01-product-data/product-data/api/v1/get-fund-document?appType=PRODUCT_PAGE&appSubType=ISHARES&targetSite=us-ishares&locale=en_US&portfolioId={pid}&component=fundDownload&userType=individual")
    for _ in range(tries):
        r=requests.get(u,headers={'User-Agent':UA,'Referer':f'https://www.ishares.com/us/products/{pid}/'},timeout=120)
        if r.status_code==200 and r.text.startswith('<?xml'): return r.text
    raise RuntimeError(f'iShares download failed {pid}')
def ishares_parse(xml):
    sheets={}
    for m in re.finditer(r'<ss:Worksheet ss:Name="([^"]*)">(.*?)</ss:Worksheet>',xml,flags=re.S):
        rows=[]
        for rm in re.finditer(r'<ss:Row[^>]*>(.*?)</ss:Row>',m.group(2),flags=re.S):
            out=[]
            for cm in re.finditer(r'<ss:Cell([^>]*?)(?:/>|>(.*?)</ss:Cell>)',rm.group(1),flags=re.S):
                im=re.search(r'ss:Index="(\d+)"',cm.group(1))
                if im:
                    while len(out)<int(im.group(1))-1: out.append('')
                dm=re.search(r'<ss:Data[^>]*>(.*?)</ss:Data>',cm.group(2) or '',flags=re.S)
                out.append(re.sub(r'<[^>]+>','',dm.group(1)).strip() if dm else '')
            rows.append(out)
        sheets[m.group(1)]=rows
    return sheets
def _f(x):
    try: return float(str(x).replace(',',''))
    except Exception: return None
def _d(s):
    s=s.strip()
    for fmt in ('%b %d, %Y','%d-%b-%Y','%m/%d/%Y','%Y-%m-%d'):
        try: return dt.datetime.strptime(s,fmt).date().isoformat()
        except Exception: pass
    return None
def ishares_history(pid):
    sh=ishares_parse(ishares_xml(pid))
    hist=sh.get('Historical') or sh.get('historical') or []
    hdr=None; rows=[]
    for r in hist:
        if r and r[0].strip()=='As Of': hdr=r; continue
        if hdr and r and _d(r[0]):
            try: rows.append((_d(r[0]),_f(r[hdr.index('NAV per Share')]),_f(r[hdr.index('Shares Outstanding')])))
            except ValueError: pass
    rows.sort()
    return {'rows':rows,'header':hdr,'sheets':list(sh.keys())}
def flows_from_rows(rows):
    out={}
    for i in range(1,len(rows)):
        d,nav,sh=rows[i]; pd_,pnav,psh=rows[i-1]
        if sh is None or psh is None or pnav is None: out[d]=None; continue
        out[d]=(round((sh-psh)*pnav),sh,psh,pnav,pd_)
    return out

def ssga_history(t):
    import pandas as pd, io
    r=requests.get(f"https://www.ssga.com/library-content/products/fund-data/etfs/us/navhist-us-en-{t.lower()}.xlsx",headers={'User-Agent':UA},timeout=90)
    r.raise_for_status()
    x=pd.read_excel(io.BytesIO(r.content),header=None)
    i=x.index[x.iloc[:,0].astype(str).str.strip()=='Date'][0]
    rows=[]
    for _,row in x.iloc[i+1:,:4].iterrows():
        d=_d(str(row.iloc[0]))
        if not d: continue
        rows.append((d,_f(row.iloc[1]),_f(row.iloc[2])))
    rows.sort()
    return {'rows':rows}
