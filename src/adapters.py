"""Read-only public adapters. Quote timestamps are provider-local snapshots."""
from datetime import datetime
from email.utils import parsedate_to_datetime
from statistics import median
from zoneinfo import ZoneInfo
import json,math,re,requests
import xml.etree.ElementTree as ET
from urllib.parse import parse_qs,urlsplit
from .events import CAT,SECTORS,encode
from .market import TZ
from . import resources

NY=ZoneInfo('America/New_York')
FED='https://www.federalreserve.gov/feeds/press_monetary.xml'
BIS='https://www.federalregister.gov/api/v1/documents.json?conditions[agencies][]=industry-and-security-bureau&per_page=30'
HK='https://www.hkexnews.hk/ncms/json/eds/lcisehk1relsdc_1.json'
SEC_IR='https://investor.nvidia.com/rss/SECFiling.aspx?Exchange=CIK&Symbol=0001045810'
CN='https://np-anotice-stock.eastmoney.com/api/security/ann?sr=-1&page_size=100&page_index=1&ann_type=A&stock_list='
INDEX={'A':'sh000300','HK':'hkHSI','US':'us.INX'}
FEEDS={**{k:'overseas' if k in ('NVIDIA','SK 海力士','三星') else 'news' for k in resources.SOURCES},
       '美联储':'policy','BIS':'policy','东方财富':'announcement','港交所':'announcement',
       'NVIDIA IR · SEC':'overseas',**{m:'market' for m in INDEX},'双账本':'portfolio'}
RETIRED={'SEC · NVDA':'NVIDIA IR · SEC'}


def get(url):
    r=requests.get(url,timeout=(4,12),headers={'User-Agent':'AICInvest academic research https://github.com/Yanbosunwave/aicinvest'})
    r.raise_for_status()
    return r


def code(t,m):
    return ('sh' if t.startswith('6') else 'sz')+t if m=='A' else m.lower()+t


def quotes(m,at):
    symbols={code(t,m):t for t,r in CAT.items() if r['m']==m and t!='301398'}
    symbols[INDEX[m]]=INDEX[m]
    out=[]
    url='https://qt.gtimg.cn/q='+','.join(symbols)
    for line in get(url).content.decode('gbk','replace').splitlines():
        try:
            k,s=line.split('="')
            t=symbols[k[2:]]
            x=s.split('~')
            dt=datetime.strptime(re.sub(r'\D','',x[30])[:14],'%Y%m%d%H%M%S').replace(tzinfo=NY if m=='US' else TZ)
            p,prev,vol=map(float,(x[3],x[4],x[6]))
            change=100*(p/prev-1)
            if not all(math.isfinite(v) and v>0 for v in (p,prev,vol)) or dt>at or (at-dt).days>10:continue
            if abs(float(x[32])-change)>.3:continue
            out.append(dict(t=t,m=m,price=p,change=round(change,2),volume=vol,stamp=dt.isoformat(),session=str(dt.date()),
                            url='https://qt.gtimg.cn/q='+k[2:],source='腾讯快照 · '+m))
        except (ValueError,IndexError,KeyError,ZeroDivisionError):continue
    if not out:raise ValueError('无有效报价')
    return out


def alerts(c,rows,held):
    benchmarks={(r['m'],r['session']):r['change'] for r in rows if r['t'] in INDEX.values()}
    sectors={}
    for r in rows:
        t,m,day=r['t'],r['m'],r['session']
        old=c.execute('select data from marks where t=?',[t]).fetchone()
        old=json.loads(old[0]) if old else {}
        if old.get('stamp','')>=r['stamp']:continue
        index=t in INDEX.values()
        sector=CAT[t]['sector'] if not index else None
        if sector:sectors.setdefault((m,day,sector),[]).append(r)
        change=r['change']
        labels=[]
        if abs(change)>=(3 if index else 5):
            labels.append(('涨幅' if change>0 else '跌幅')+('超过10%' if abs(change)>=10 else '异动'))
        same=old.get('session')==day
        if same and r['volume']>0:
            delta=r['volume']-old['volume']
            interval=(datetime.fromisoformat(r['stamp'])-datetime.fromisoformat(old['stamp'])).total_seconds()
            if delta>=0 and interval>0:
                r['speed']=delta/interval
                if 60<=interval<=600 and old.get('speed',0)>0 and r['speed']>=old['speed']*4:labels.append('量速放大')
        c.execute('insert or replace into marks values(?,?,?,?)',(t,day,r['stamp'],encode(r)))
        for label in labels:
            title=t+' '+label
            yield dict(r,kind='price',title=title,held=t in held,key=title,period=day,tickers=[t],verification='报价算术已核，待交叉验证')
    for (m,day,s),group in sectors.items():
        bench=benchmarks.get((m,day))
        if bench is None or len(group)<3:continue
        excess=median(r['change'] for r in group)-bench
        if abs(excess)>=3:
            yield dict(group[0],kind='price',period=day,title=m+s+('强于' if excess>0 else '弱于')+'基准≥3个百分点',
                       sectors=[s],excess=excess,sample=[r['t'] for r in group])


def sec_ir(raw,at):
    if len(raw)>3_000_000 or b'<!DOCTYPE' in raw.upper() or b'<!ENTITY' in raw.upper():raise ValueError('invalid feed')
    rows=[]
    for item in ET.fromstring(raw).findall('./channel/item')[:100]:
        title=item.findtext('title') or ''
        match=re.fullmatch(r'NVIDIA Corporation - (10-Q|10-K|8-K) - .+',title)
        if not match:continue
        try:
            url=urlsplit(item.findtext('link') or '')
            filing=parse_qs(url.query).get('FilingId',[])
            if (url.scheme!='https' or url.netloc!='investor.nvidia.com' or
                url.path!='/financial-info/sec-filings/sec-filings-details/default.aspx' or
                len(filing)!=1 or not filing[0].isdecimal()):continue
            published=parsedate_to_datetime(item.findtext('pubDate'))
            if not published.tzinfo:continue
            stamp=published.replace(hour=23,minute=59,second=0,microsecond=0)
            if not (stamp<=at and (at-stamp).days<=30):continue
        except (ValueError,TypeError,AttributeError,OverflowError):continue
        day=str(stamp.date())
        rows.append(dict(source='NVIDIA IR · SEC',kind='overseas',title='NVIDIA '+match[1]+' '+day,
            url=url.geturl(),stamp=stamp.isoformat(),tickers=['NVDA'],period=day,key=filing[0],
            verification='发行人 SEC 申报索引，原文待核'))
    return rows


def fetch(name,at):
    if name in INDEX:return quotes(name,at)
    if name in resources.SOURCES:
        rows,status=resources.fetch(name,at,include_unmatched=True)
        if not status['ok']:raise ValueError(status['error'])
        return [dict(r,kind=FEEDS[name]) for r in rows]
    rows=[]
    def add(title,url,dt,tickers=(),sectors=(),**kw):
        if dt<=at and (at-dt).days<=30 and url.startswith('https://'):
            rows.append(dict(source=name,kind=FEEDS[name],title=title,url=url,stamp=dt.isoformat(),
                tickers=tickers,sectors=sectors,verification='官方索引，正文待核' if name!='东方财富' else '公告索引，原文待核',**kw))
    if name=='美联储':
        raw=get(FED).content
        if b'<!ENTITY' in raw.upper():raise ValueError()
        for item in ET.fromstring(raw).findall('./channel/item'):
            add(item.findtext('title'),item.findtext('link'),parsedate_to_datetime(item.findtext('pubDate')))
    elif name=='BIS':
        for item in get(BIS).json()['results']:
            title=item['title']
            tags=SECTORS[:3] if re.search(r'export|semiconductor|computing|entity list',title,re.I) else []
            add(title,item['html_url'],datetime.fromisoformat(item['publication_date']).replace(tzinfo=NY,hour=23,minute=59),sectors=tags,document=item.get('document_number'),abstract=(item.get('abstract') or '')[:2000])
    elif name=='东方财富':
        url=CN+','.join(t for t,r in CAT.items() if r['m']=='A' and t!='301398')
        for item in get(url).json()['data']['list']:
            symbols=[r['stock_code'] for r in item['codes'] if r['stock_code'] in CAT]
            if not symbols:continue
            add(item['title'],'https://data.eastmoney.com/notices/detail/'+symbols[0]+'/'+item['art_code']+'.html',
                datetime.fromisoformat(item['display_time'][:19]).replace(tzinfo=TZ),symbols)
    elif name=='港交所':
        for item in get(HK).json()['newsInfoLst']:
            tickers=[r['sc'].zfill(5) for r in item['stock'] if r['sc'].zfill(5) in CAT]
            if not tickers:continue
            dt=datetime.strptime(item['relTime'],'%d/%m/%Y %H:%M').replace(tzinfo=TZ)
            add(item['title'],'https://www.hkexnews.hk'+item['webPath'],dt,tickers)
    elif name=='NVIDIA IR · SEC':
        rows.extend(sec_ir(get(SEC_IR).content,at))
    return rows
