"""Exchange times are stored and displayed in Shanghai time."""
from datetime import datetime,timedelta
from functools import lru_cache
import math,requests
from .market import TZ,META,FOCUS
from .history import get
from concurrent.futures import ThreadPoolExecutor

@lru_cache
def calendar(market):
    import exchange_calendars as xc
    return xc.get_calendar({'A':'XSHG','US':'XNYS','HK':'XHKG'}[market])

def opening(symbol,at):
    cal=calendar(META[symbol][0])
    local=at.astimezone(cal.tz)
    session=cal.date_to_session(local.date(), direction='next')
    if cal.session_open(session)<=at:
        session=cal.next_session(session)
    return cal.session_open(session).to_pydatetime().astimezone(TZ)

def session_date(symbol,stamp):
    cal=calendar(META[symbol][0])
    return datetime.fromtimestamp(stamp,cal.tz).date().isoformat()

def fresh(symbol,stamp,at):
    if not stamp or stamp>at.timestamp():return False
    cal=calendar(META[symbol][0])
    day=at.astimezone(cal.tz).date()
    session=cal.date_to_session(day,direction='previous')
    if cal.session_open(session)>at:session=cal.previous_session(session)
    return session_date(symbol,stamp)==str(session.date())

def fx_quotes(symbol,pair=None):
    if symbol=='300308':return []
    pair=pair or {'NVDA':'USDCNY=X','00981':'HKDCNY=X'}[symbol]
    url='https://query1.finance.yahoo.com/v8/finance/chart/'+pair+'?range=1mo&interval=1d'
    resp=requests.get(url,timeout=10,headers={'User-Agent':'Mozilla/5.0'})
    resp.raise_for_status()
    series=resp.json()['chart']['result'][0]
    if series['meta']['symbol']!=pair or series['meta']['currency']!='CNY':raise ValueError()
    return [dict(ts=int(ts),rate=rate,pair=pair) for ts,rate in zip(series['timestamp'],series['indicators']['quote'][0]['open'])
            if rate and math.isfinite(rate) and rate>0]

def exchange(symbol,quotes,at):
    if symbol=='300308':return 1.0
    valid=[v for v in quotes.get(symbol,[]) if 0<=at.timestamp()-v['ts']<=4*86400]
    if not valid:raise ValueError('缺有效汇率')
    return max(valid,key=lambda v:v['ts'])['rate']

def enrich(snap):
    by_symbol={r['t']:r for r in snap['rows'] if r['t'] in FOCUS}
    def download(t):
        rates=[]
        for pair in ([None,'USDCNY=X'] if t=='NVDA' else [None]):
            try:rates=fx_quotes(t,pair)
            except (requests.RequestException,ValueError,KeyError,IndexError,TypeError):continue
            if rates:break
        row=by_symbol.get(t)
        if not row or not row.get('series'):row=get(t)
        return t,rates,(row or {}).get('series',[])
    with ThreadPoolExecutor(3) as pool:
        items=list(pool.map(download,FOCUS))
    snap['fx']={t:rates for t,rates,_ in items}
    snap['bars']={t:bars for t,_,bars in items}
    from .filings import fetch,supplement
    from .market import now
    snap['filings']=supplement(fetch(),now())
    snap['at']=now().isoformat(timespec='seconds')
    return snap
