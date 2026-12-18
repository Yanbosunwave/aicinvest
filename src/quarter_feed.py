"""Immutable public daily-bar payloads for read-only, rolling research."""
from concurrent.futures import ThreadPoolExecutor
import time, requests, json, hashlib, os
from .market import HOME, META, SECTORS, now
from .universe import CODES

MARKETS={'A':('000300.SS','沪深300','CNY'),'HK':('^HSI','恒生指数','HKD'),'US':('^GSPC','标普500','USD')}
def universe():
    stocks={t:(m,n,SECTORS[i]) for t,(m,n,i) in META.items()}
    for m,groups in CODES.items():
        for i,group in enumerate(groups):
            for ticker in group.split():
                stocks.setdefault(ticker,(m,ticker,SECTORS[i]))
    return stocks

def symbol(t,m):
    if m=='HK':return t[1:]+'.HK' if t.startswith('0') else t+'.HK'
    if m=='A':return t+('.SS' if t.startswith('6') else '.SZ')
    return t

def instruments():
    return {**{t:symbol(t,m) for t,(m,_,_) in universe().items()},**{m:i[0] for m,i in MARKETS.items()}}

def directory(at):
    return HOME/'quarter'/at.date().isoformat()/('' if at.hour<6 else 'daily')

def store_payload(folder,key,url,raw):
    fingerprint=hashlib.sha256(raw).hexdigest()
    name=folder/(fingerprint+'.json')
    if not name.exists():
        tmp=name.with_suffix(f'.{os.getpid()}.tmp')
        tmp.write_bytes(raw)
        tmp.replace(name)
    return dict(url=url,key=key,sha256=fingerprint,retrieved=now().isoformat(timespec='seconds'))

def read_payload(folder,ref):
    raw=(folder/(ref['sha256']+'.json')).read_bytes()
    if hashlib.sha256(raw).hexdigest()!=ref['sha256']:raise ValueError('data hash mismatch')
    return json.loads(raw)

def download(folder,key,sym,span):
    if key=='A':
        url='https://web.ifzq.gtimg.cn/appstock/app/fqkline/get?param=sh000300,day,,,120,qfq'
        try:
            resp=requests.get(url,timeout=12)
            resp.raise_for_status()
            x=resp.json()['data']['sh000300']
            if not (x.get('qfqday') or x.get('day')):raise ValueError()
            return store_payload(folder,key,url,resp.content)
        except (requests.RequestException,KeyError,ValueError,TypeError):
            return dict(url=url,key=key,error='CSI300')
    url=f'https://query1.finance.yahoo.com/v8/finance/chart/{sym}?range={span}&interval=1d'
    try:
        time.sleep(.32)
        resp=requests.get(url,headers={'User-Agent':'Mozilla/5.0'},timeout=12)
        resp.raise_for_status()
        result=resp.json()['chart']['result'][0]
        if result['meta']['symbol']!=sym or len(result.get('timestamp',[]))<45:raise ValueError('symbol')
        return store_payload(folder,key,resp.url,resp.content)
    except (requests.RequestException,KeyError,ValueError,IndexError,TypeError) as exc:
        return dict(url=url,key=key,error=type(exc).__name__,status=getattr(getattr(exc,'response',None),'status_code',None))

def atomic(path,obj):
    tmp=path.with_suffix(f'.{os.getpid()}.tmp')
    tmp.write_text(json.dumps(obj,ensure_ascii=False,allow_nan=False),encoding='utf8')
    tmp.replace(path)

CHECKS={'02432':'hk02432','01478':'hk01478','SERV':'usSERV.OQ','300308':'sz300308','00981':'hk00981','NVDA':'usNVDA.OQ'}

def checks(folder,refresh=False):
    results={}
    for t,code in CHECKS.items():
        path=folder/('raw-'+code+'.json')
        if not path.exists() or refresh:
            url='https://web.ifzq.gtimg.cn/appstock/app/fqkline/get?param='+code+',day,,,120,'
            try:
                resp=requests.get(url,timeout=10)
                resp.raise_for_status()
                data=resp.json()['data'][code]
                if not (data.get('qfqday') or data.get('day')):continue
                atomic(path,store_payload(folder,code,url,resp.content))
            except (requests.RequestException,TypeError,KeyError,ValueError):continue
        results[t]=json.loads(path.read_text(encoding='utf8'))
    return results

def collect(at,refresh=False):
    folder=directory(at)
    folder.mkdir(exist_ok=True,parents=True)
    manifest=folder/'daily.json'
    refs=json.loads(manifest.read_text(encoding='utf8')) if manifest.exists() and not refresh else {}
    codes=instruments()
    for span in ('6mo','3mo'):
        todo=[k for k in codes if not refs.get(k,{}).get('sha256')]
        if not todo:break
        with ThreadPoolExecutor(3) as pool:
            for j,r in enumerate(pool.map(lambda k:download(folder,k,codes[k],span),todo)):
                refs[r['key']]=r
                if j%15==0:atomic(manifest,refs)
        atomic(manifest,refs)
        print(span,len(todo),sum(bool(r.get('sha256')) for r in refs.values()),'/',len(codes),flush=True)
        if sum(r.get('status')==429 for r in refs.values())>3:break
    refs['checks']=checks(folder,refresh)
    return refs

if __name__=='__main__':
    refs=collect(now())
    print({k:r.get('status') or r.get('error') for k,r in refs.items() if k!='checks' and not r.get('sha256')})

def close_checks(folder,refs,end):
    """Secondary unadjusted close when the main provider has an empty close."""
    from zoneinfo import ZoneInfo
    missing={}
    for t,(m,_,_) in universe().items():
        if m!='US' or not refs.get(t,{}).get('sha256'):continue
        j=read_payload(folder,refs[t])['chart']['result'][0]
        days=[now().fromtimestamp(ts,ZoneInfo('America/New_York')).date().isoformat() for ts in j['timestamp']]
        if end in days and j['indicators']['quote'][0]['close'][days.index(end)] is None:
            ex=j['meta']['exchangeName']
            if ex in ('NYQ','NMS','NGM','NCM'):missing[t]='us'+t+('.N' if ex=='NYQ' else '.OQ')
    def alternative(item):
        t,code=item
        url='https://web.ifzq.gtimg.cn/appstock/app/fqkline/get?param='+code+',day,,,120,'
        cache=folder/('end-'+code+'.json')
        try:
            if cache.exists():
                ref=json.loads(cache.read_text(encoding='utf8'))
                if any(r[0]==end for r in read_payload(folder,ref)['data'][code]['day']):return t,ref
            time.sleep(.35)
            resp=requests.get(url,timeout=9)
            resp.raise_for_status()
            if any(r[0]==end for r in resp.json()['data'][code]['day']):
                ref=store_payload(folder,code,url,resp.content)
                atomic(cache,ref)
                return t,ref
        except (KeyError,ValueError,TypeError,requests.RequestException):pass
        return t,None
    with ThreadPoolExecutor(2) as pool:
        return {t:r for t,r in pool.map(alternative,missing.items()) if r}
