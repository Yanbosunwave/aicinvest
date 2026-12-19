"""Durable evidence, linked revisions and resumable work. Timestamps in Shanghai."""
from datetime import datetime,timedelta
import json,re
from .market import ROOT,TZ,SECTORS,FOCUS,digest

CAT={r['t']:r for r in json.loads((ROOT/'src/catalog.json').read_bytes())}
CHAINS=json.loads((ROOT/'src/chains.json').read_bytes())
SCHEMA="""
CREATE TABLE IF NOT EXISTS sources(name PRIMARY KEY,kind,checked,success,due,frequency,failures,error,count,owner);
CREATE TABLE IF NOT EXISTS evidence(id PRIMARY KEY,event,source,url,published,received,period,verification,raw);
CREATE INDEX IF NOT EXISTS event_ref ON evidence(event);
CREATE TABLE IF NOT EXISTS inbox(id PRIMARY KEY,family,version,stamp,expires,kind,title,level,reason,impact);
CREATE TABLE IF NOT EXISTS jobs(event,stage,status,attempts,due,updated,result,PRIMARY KEY(event,stage));
CREATE TABLE IF NOT EXISTS review(id PRIMARY KEY,stamp,event,t,action,record);
CREATE TABLE IF NOT EXISTS daily(day PRIMARY KEY,start,cutoff,body,detail);
CREATE TABLE IF NOT EXISTS marks(t PRIMARY KEY,session,stamp,data);
CREATE TABLE IF NOT EXISTS pulses(id PRIMARY KEY,stamp,kind,data);
CREATE INDEX IF NOT EXISTS pulse_time ON pulses(stamp);
CREATE TABLE IF NOT EXISTS thesis(t,version,stamp,event,data,PRIMARY KEY(t,version));
CREATE TABLE IF NOT EXISTS track(day,book,data,PRIMARY KEY(day,book));
"""


def install(c):
    for sql in SCHEMA.split(';'):
        if sql.strip():c.execute(sql)


def encode(obj):
    return json.dumps(obj,ensure_ascii=False,allow_nan=False,separators=(',',':'))


def read(c,key,default=None):
    row=c.execute('select v from state where k=?',[key]).fetchone()
    return json.loads(row[0]) if row else default


def put(c,key,value):
    c.execute('insert or replace into state values(?,?)',(key,encode(value)))


def pulse(c,at,kind,data):
    stamp=at.isoformat()
    c.execute('insert or ignore into pulses values(?,?,?,?)',(digest([kind,stamp,data]),stamp,kind,encode(data)))


def classify(d):
    title=d['title']
    if d['kind']=='risk':return 4,'组合阈值触发'
    if re.search(r'立案调查|立案調查|退市|出口禁令|破产|bankruptcy|trading halt|export ban',title,re.I):
        return 4,'监管、供应中断或偿付冲击'
    if d['kind']=='policy':
        return (3,'政策原文待核') if d.get('sectors') else (1,'宏观摘要')
    if d['kind']=='price':
        return (4 if d.get('held') and abs(d.get('change',0))>=10 else 3 if d.get('held') else 2),'价格、量能或相对表现越界'
    if d['kind']=='filing' or re.search(r'季度报告|年度报告|半年度报告|年報|中期業績|季度業績|10-[KQ]|8-K|quarterly results',title,re.I):
        d['kind']='filing'
        return 3,'业绩及估值复核'
    if re.search(r'业绩预告|重大合同|重组|并购|收购|問詢|问询|股权|盈利警告|merger|acquisition|export control',title,re.I):
        return 3,'经营或治理变化'
    if not d.get('sectors') and not d.get('tickers'):return 0,'未匹配科技范围'
    if d['kind']=='announcement' or re.search(r'突破|订单|launch|breakthrough|introduc|announce|unveil',title,re.I):
        return 2,'产品、订单或新公告'
    return 1,'行业动态'


def exposure(tickers,sectors,kind):
    direct=set(tickers)
    paths=[]
    if kind=='policy':
        direct.update(t for t,r in CAT.items() if r['sector'] in sectors)
    indirect=set()
    for chain in CHAINS:
        nodes=chain['nodes']
        for i,j in chain['edges']:
            for a,b,via in [(i,j,'供给减少可能推高成本'),(j,i,'需求或资本开支变化可能影响订单')]:
                if not direct.intersection(nodes[a]['tickers']):continue
                targets=set(nodes[b]['tickers'])-direct
                if targets:
                    indirect.update(targets)
                    paths.append([nodes[a]['name'],nodes[b]['name'],via,sorted(targets)])
    return dict(direct=sorted(direct),indirect=sorted(indirect),sectors=sorted(sectors),
                paths=paths,confidence='传导方向、受益及受损程度均待验证，非确认的订单关系')


def ingest(c,d,at):
    d=dict(d)
    dt=datetime.fromisoformat(d['stamp'])
    if not dt.tzinfo or dt>at:raise ValueError('无时区或未来信息')
    title=d['title'].strip()
    tickers=set(d.get('tickers',[])) & CAT.keys()
    if d['kind'] in ('news','overseas','announcement'):
        for t,r in CAT.items():
            if (r['n']!=t and r['n'] in title) or (len(t)>=3 and re.search(r'\b'+re.escape(t)+r'\b',title)):
                tickers.add(t)
        if 'nvidia' in title.lower():tickers.add('NVDA')
    sectors={CAT[t]['sector'] for t in tickers}|(set(d.get('sectors',[])) & set(SECTORS))
    d.update(tickers=sorted(tickers),sectors=sorted(sectors))
    level,reason=classify(d)
    if not tickers and not sectors and d['kind'] not in ('policy','risk','price'):
        level,reason=0,'未匹配科技范围'
    kind=d['kind']
    period=d.get('period',str(dt.astimezone(TZ).date()))
    clean=re.sub(r'[^\w]|_|更正|修订|更新|correction|update','',title.casefold())
    if kind=='filing' and tickers and 'period' in d:clean='report'
    if kind in ('filing','announcement') and clean!='report':clean+='|'+','.join(sorted(tickers))
    family=digest([period,d.get('key',clean),kind if kind not in ('news','overseas') else 'news'])
    if clean=='report':family=digest([period,clean,d.get('key',''),sorted(tickers)])
    revision=d.get('revision') or (title if re.search('更正|修订|correction|revised|/A$',title,re.I) else '')
    eid=digest([family,revision])
    raw=digest([eid,d['source'],d['url'],title,d['stamp']])
    if c.execute('select 1 from evidence where id=?',[raw]).fetchone():return eid
    stamp=at.isoformat()
    c.execute('insert into evidence values(?,?,?,?,?,?,?,?,?)',(raw,eid,d['source'],d['url'],d['stamp'],stamp,
        period,d.get('verification','二手线索，待核原文'),encode(d)))
    if c.execute('select 1 from inbox where id=?',[eid]).fetchone():return eid
    impact=exposure(tickers,sectors,kind) if level>=2 else dict(direct=sorted(tickers),indirect=[],sectors=sorted(sectors))
    impact['targets']=[t for t in FOCUS if t in impact['direct']+impact['indirect']]
    ttl=timedelta(minutes=20) if kind in ('risk','price') else timedelta(hours=24)
    expires=(dt.astimezone(TZ)+ttl).isoformat()
    version=c.execute('select count(*) from inbox where family=?',[family]).fetchone()[0]+1
    c.execute('insert into inbox values(?,?,?,?,?,?,?,?,?,?)',(eid,family,version,stamp,expires,kind,title,level,reason,encode(impact)))
    if version>1:
        c.execute('update inbox set expires=min(expires,?) where family=? and version<?',(stamp,family,version))
    if level>=2:
        c.execute("insert into jobs values(?,?,'Waiting',0,?,?,?)",(eid,'local',stamp,stamp,'{}'))
    return eid


def claim(c,stage,at):
    stamp=at.isoformat()
    c.execute('BEGIN IMMEDIATE')
    # Never automatically repeat an interrupted paid request with unknown billing.
    c.execute("""update jobs set status='Blocked',result=?,updated=? where stage='committee'
        and status='Running' and due<=?""",(encode({'note':'中断，须对账后补审'}),stamp,stamp))
    c.execute("""update jobs set status='Blocked',result=?,updated=? where stage='committee'
        and status='Waiting' and event in (select id from inbox where expires<=?)""",
        (encode({'note':'已过事件窗口，仅存档'}),stamp,stamp))
    row=c.execute("""select i.*,j.attempts from jobs j join inbox i on i.id=j.event
        where stage=? and status in ('Waiting','Retrying','Running') and due<=?
        order by level desc,stamp limit 1""",(stage,stamp)).fetchone()
    if row:
        c.execute("""update jobs set status='Running',attempts=attempts+1,due=?,updated=?
            where event=? and stage=?""",((at+timedelta(minutes=25 if stage=='committee' else 10)).isoformat(),stamp,row['id'],stage))
    c.commit()
    return dict(row,impact=json.loads(row['impact'])) if row else None


def finish(c,row,stage,at,result,status='Completed'):
    delay=0
    if status=='Retrying':
        if row['attempts']>=2:status='Failed'
        delay=60*(2**min(5,row['attempts']))
    c.execute("""update jobs set status=?,result=?,updated=?,due=?
        where event=? and stage=? and status='Running' and attempts=?""",
        (status,encode(result),at.isoformat(),(at+timedelta(seconds=delay)).isoformat(),row['id'],stage,row['attempts']+1))
