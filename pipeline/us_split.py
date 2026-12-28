import pandas as pd, re, json
sp=pd.read_csv('sp500.csv'); spset=set(sp.Symbol.str.replace('.','/',regex=False))
fr=[]
for ex in ['nasdaq','nyse','amex']:
    d=pd.read_csv(f'scr_{ex}.csv'); d['exch']=ex; fr.append(d)
d=pd.concat(fr); d['mc']=pd.to_numeric(d.marketCap,errors='coerce').fillna(0)
bad=re.compile(r'preferred|depositary|warrant|\bunits?\b|\brights?\b|notes due|debenture|%|trust preferred|subordinated|perpetual',re.I)
d['badtype']=d.name.fillna('').str.contains(bad)
d['inSP']=d.symbol.isin(spset)
def norm(n):
    n=re.sub(r'\b(Class [A-Z]|Series [A-Z0-9]+|Common Stock|Capital Stock|Ordinary Shares?|Common Shares?|Subordinate Voting Shares|American Depositary Shares|New York Registry Shares)\b.*$','',str(n),flags=re.I)
    return re.sub(r'[^a-z0-9]','',n.lower())
d['co']=d.name.map(norm)
keep=d[(~d.badtype)|(d.inSP)].copy()
keep=keep[(keep.country=='United States')|(keep.inSP)]
print('missing SP in screener', spset-set(d.symbol))
# company-level: per company keep max mc row, inSP if any class in SP, exch of max row
g=keep.sort_values('mc',ascending=False).groupby('co').agg(sym=('symbol','first'),mc=('mc','first'),exch=('exch','first'),inSP=('inSP','max'),n=('symbol','count'),name=('name','first'))
g['bucket']=g.apply(lambda r: ('overlap' if r.exch=='nasdaq' else 'sp_only') if r.inSP else ('nasdaq_only' if r.exch=='nasdaq' else 'other'),axis=1)
s=g.groupby('bucket').agg(mc=('mc','sum'),n=('mc','size'))
print(s.assign(T=s.mc/1e12)); print('total',g.mc.sum()/1e12, 'SP total',g[g.inSP].mc.sum()/1e12, g.inSP.sum())
print(g[g.n>1].sort_values('mc',ascending=False).head(15)[['sym','mc','n','name']])
print(g.sort_values('mc',ascending=False).head(12)[['sym','mc','bucket']])
g.to_csv('us_companies.csv')
