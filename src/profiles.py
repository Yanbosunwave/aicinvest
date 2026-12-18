"""Public, read-only company file supplements. Never used to approve orders."""
from concurrent.futures import ThreadPoolExecutor
from datetime import date
import json, math, time
import requests
from .market import HOME, ROOT, digest, now
from .quarter_feed import universe, atomic, store_payload, read_payload

ROUTES={'A':'RPT_LICO_FN_CPD','US':'RPT_USF10_FN_GMAININDICATOR','HK':'RPT_HKF10_FN_MAININDICATOR'}

def query(t,m):
    host='datacenter-web.eastmoney.com' if m=='A' else 'datacenter.eastmoney.com/securities'
    params=dict(reportName=ROUTES[m],columns='ALL',filter=f'(SECURITY_CODE="{t}")',
                sortColumns='REPORTDATE' if m=='A' else 'REPORT_DATE',sortTypes='-1',pageSize=9,source='F10',client='PC')
    return requests.Request('GET','https://'+host+'/api/data/v1/get',params=params).prepare().url

def obtain(folder,item):
    t,(m,_,_)=item
    url=query(t,m)
    path=folder/(t+'.ref')
    if path.exists():
        ref=json.loads(path.read_text(encoding='utf8'))
        if ref['url']==url:return t,ref
    try:
        time.sleep(.36)
        r=requests.get(url,timeout=9,headers={'User-Agent':'Mozilla/5.0'})
        r.raise_for_status()
        data=r.json()['result']['data']
        if not data or data[0]['SECURITY_CODE']!=t:raise ValueError('code')
        ref=store_payload(folder,t,url,r.content)
        atomic(path,ref)
        return t,ref
    except (requests.RequestException,KeyError,TypeError,ValueError,IndexError) as e:
        return t,dict(error=type(e).__name__,url=url)

def fetch(at):
    folder=HOME/'profiles'/at.date().isoformat()
    folder.mkdir(parents=True,exist_ok=True)
    with ThreadPoolExecutor(3) as pool:
        refs=dict(pool.map(lambda item:obtain(folder,item),universe().items()))
    atomic(folder/'sources.json',refs)
    return folder,refs


def hk_currency(folder,t):
    fields='SECUCODE,SECURITY_CODE,SECURITY_NAME_ABBR,START_DATE,REPORT_DATE,FISCAL_YEAR,CURRENCY,ACCOUNT_STANDARD,REPORT_TYPE'
    url='https://datacenter.eastmoney.com/securities/api/data/v1/get'
    path=folder/(t+'.currency')
    try:
        if path.exists():
            ref=json.loads(path.read_text(encoding='utf8'))
            obj=read_payload(folder,ref)
        else:
            time.sleep(.4)
            resp=requests.get(url,params=dict(reportName='RPT_CUSTOM_HKSK_APPFN_CASHFLOW_SUMMARY',
                columns=fields,filter=f'(SECUCODE="{t}.HK")',source='F10',client='PC'),timeout=10)
            resp.raise_for_status()
            obj=resp.json()
            ref=store_payload(folder,t,resp.url,resp.content)
        entries=obj['result']['data'][0]['REPORT_LIST']
        currencies={r['REPORT_DATE'][:10]:r.get('CURRENCY') for r in entries if r['SECUCODE']==t+'.HK'}
        if currencies:atomic(path,ref)
        return currencies,ref['url']
    except (OSError,KeyError,TypeError,ValueError,IndexError):return {},None

def number(x):
    return x if isinstance(x,(int,float)) and math.isfinite(x) else None

def financials(t,m,items,cutoff,currencies):
    # Explicitly separate single quarters from fiscal YTD results, including US filings.
    records=[]
    for row in items:
        if row.get('SECURITY_CODE')!=t or not row.get('SECUCODE','').startswith(t+'.'):continue
        try:
            end=date.fromisoformat(row['REPORTDATE' if m=='A' else 'REPORT_DATE'][:10])
            begin=date(end.year,1,1) if m=='A' else date.fromisoformat(row['START_DATE'][:10])
            seen=max((row.get(k) or '')[:10] for k in ('NOTICE_DATE','UPDATE_DATE'))
            if not begin<=end<cutoff or (seen and not end<=date.fromisoformat(seen)<cutoff):continue
            if m!='HK' and not seen:continue
            revenue,profit,growth,earnings={
                'A':('TOTAL_OPERATE_INCOME','PARENT_NETPROFIT','YSTZ','SJLTZ'),
                'US':('OPERATE_INCOME','PARENT_HOLDER_NETPROFIT','OPERATE_INCOME_YOY','PARENT_HOLDER_NETPROFIT_YOY'),
                'HK':('OPERATE_INCOME','HOLDER_PROFIT','OPERATE_INCOME_YOY','HOLDER_PROFIT_YOY')
            }[m]
            unit={'A':'人民币','US':row.get('CURRENCY'),'HK':currencies.get(str(end))}[m]
            # HK summary data for USD issuers can be translated at a vendor rate.
            show=bool(unit) and not (m=='HK' and unit=='美元')
            rev,inc=number(row.get(revenue)),number(row.get(profit))
            if rev is None or rev<=0:continue
            label=row.get('DATE_TYPE') if m=='US' else '年初至今' if m=='A' else row.get('REPORT_TYPE')
            records.append(dict(start=str(begin),end=str(end),label=label,notice=seen or None,
                revenue=rev if show else None,income=inc if show else None,
                revenueYoY=number(row.get(growth)),profitYoY=number(row.get(earnings)),
                currency=unit,margin=100*inc/rev if inc is not None else None))
        except (KeyError,TypeError,ValueError):continue
    # Prefer the longer reported period, then roll back to distinct period ends.
    chosen={}
    for r in sorted(records,key=lambda v:(v['end'],v['start'])):
        chosen.setdefault(r['end'],r)
    return list(reversed(list(chosen.values())))[:4]

def read_files():
    try:
        packet=json.loads((HOME/'profiles'/'latest.json').read_text(encoding='utf8'))
        key=packet.pop('id')
        if key==digest(packet):return dict(packet,id=key)
    except (OSError,ValueError,KeyError,TypeError,AttributeError):pass
    return None

def chart_data():
    from .quarter import latest
    import csv
    q=latest()
    if not q:return None
    base=HOME/'quarter'/q['at'][:10]
    key=q['id'][:16]
    for f in (base/key,base/'daily'/key):
        if not (f/'daily.csv').is_file():continue
        sources=json.loads((f/'sources.json').read_text(encoding='utf8'))
        if digest(sources)!=q['source']:return None
        series={}
        with (f/'daily.csv').open(encoding='utf-8-sig',newline='') as fp:
            for line in csv.DictReader(fp):
                t=line['ticker']
                series.setdefault(t,[]).append([line['session'],round(float(line['close']),5)])
        return dict(id=q['id'],series=series,urls={k:x['url'] for k,x in sources.items() if k in series},
                    extra={t:v['url'] for t,v in sources.get('closing',{}).items()})

def refresh():
    at=now()
    previous=read_files() or {}
    folder,refs=fetch(at)
    def process(item):
        t,(m,_,_)=item
        ref=refs[t]
        if 'sha256' not in ref:return t,None
        try:
            rows=read_payload(folder,ref)['result']['data']
            currencies,link=hk_currency(folder,t) if m=='HK' else ({},None)
            facts=financials(t,m,rows,at.date(),currencies)
            if not facts:return t,None
            return t,dict(name=rows[0]['SECURITY_NAME_ABBR'],at=ref['retrieved'],source=ref['url'],
                          hash=ref['sha256'],periods=facts,currencySource=link)
        except (KeyError,ValueError,IndexError,TypeError,OSError):return t,None
    with ThreadPoolExecutor(2) as pool:
        values=dict(pool.map(process,universe().items()))
    files=dict(previous.get('files',{}))
    gaps=[]
    for t,x in values.items():
        if not x or (t in files and x['periods'][0]['end']<files[t]['periods'][0]['end']):
            gaps.append(t)
        else:files[t]=x
    packet=dict(at=now().isoformat(timespec='seconds'),files=files,gaps=gaps,history=chart_data())
    packet['id']=digest(packet)
    atomic(folder/(packet['id']+'.json'),packet)
    atomic(HOME/'profiles'/'latest.json',packet)
    if HOME==ROOT/'.state' and (ROOT/'dist').exists():atomic(ROOT/'dist'/'profiles.json',packet)
    return packet

def daily():
    p=read_files()
    from .quarter import latest
    q=latest()
    if not p or p['at'][:10]!=str(now().date()) or (q and (p.get('history') or {}).get('id')!=q['id']):
        refresh()

if __name__=='__main__':
    data=refresh()
    print('Profiles:',len(data['files']),'pending:',data['gaps'],'chart:',(data['history'] or {}).get('id','')[:12])
