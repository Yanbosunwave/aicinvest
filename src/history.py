"""Independent three-market fallback and reproducible historical comparisons."""
from .market import *
from .ledger import *
import requests

def get(t):
    m,n,s=META[t]
    sym=t+('.SZ' if t[0] in '03' else '.SS') if m=='A' else t[1:]+'.HK' if m=='HK' else t
    url='https://query1.finance.yahoo.com/v8/finance/chart/'+sym+'?range=1mo&interval=1d'
    try:
        j=requests.get(url,headers={'User-Agent':'Mozilla/5.0'},timeout=10).json()['chart']['result'][0]
        if j['meta']['symbol']!=sym:return
        q=j['indicators']['quote'][0]
        series=[dict(day=datetime.fromtimestamp(ts,ZoneInfo('America/New_York') if m=='US' else TZ).date().isoformat(),ts=ts,p=round(c,4),open=o,vol=v)
            for ts,c,o,v in zip(j['timestamp'],q['close'],q['open'],q['volume']) if c and o and ts<=now().timestamp()]
        if len(series)<2:return
        last=series[-1]
        vs=[v['vol'] for v in series[-6:-1] if v['vol']]
        return dict(t=t,n=n,m=m,s=SECTORS[s],p=last['p'],ch=round((last['p']/series[-2]['p']-1)*100,2),
            vol=round(last["vol"]/statistics.mean(vs),2) if last['vol'] and vs else None,
            src=url,tag='备用名单',epoch=last['ts'],series=series)
    except (requests.RequestException,KeyError,TypeError,ValueError,IndexError):return

def sample():
    with ThreadPoolExecutor(4) as pool:
        rows=[r for r in pool.map(get,META) if r]
    return rows

def backtest(rows):
    # One stock at a time. Compare next open entry vs cash, denominator is entry gross.
    output=[]
    for r in rows:
        s=r.get('series',[])
        if r['t'] not in FOCUS or len(s)<5:continue
        start,end=s[1],s[-1]
        output.append(dict(t=r['t'],start=start['day'],end=end['day'],entry=start['open'],close=end['p'],
                           pct=round(100*(end['p']/start['open']-1),2),url=r.get("seriesSource",r["src"])))
    return output

if __name__=='__main__':
    rows=sample()
    print(len(rows),backtest(rows))
    print(freeze(rows))
    (HOME/'fallback.json').write_text(json.dumps(rows),encoding='utf8')
