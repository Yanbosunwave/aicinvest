"""Rolling three-month watchlist panel, calculated without account or API access."""
import csv
import json
import re
from .cash_review import review
from datetime import timedelta, datetime
from statistics import median, stdev
from math import isfinite, sqrt
from dateutil.relativedelta import relativedelta
from .market import now, digest, SECTORS, META, FOCUS, HOME, ROOT, TZ
from .sessions import calendar
from .quarter_feed import MARKETS, read_payload, directory, collect, atomic, universe, instruments

def confirmations(folder,ref,t):
    from .quarter_feed import CHECKS
    if not ref or ref['key']!=CHECKS.get(t):return {}
    block=read_payload(folder,ref)['data'][ref['key']]
    return {r[0]:[float(r[i]) for i in (1,3,4,2)] for r in block.get('qfqday') or block['day']}

def matches(a,b):
    return abs(a-b)<.0001

def as_bars(folder,ref,t,m,at,checks=None,notes=None):
    payload=read_payload(folder,ref)
    received=datetime.fromisoformat(ref['retrieved'])
    until=min(received,at)
    cal=calendar(m)
    if t=='A':
        block=payload['data']['sh000300']
        values=((r[0],*[float(r[i]) for i in (1,3,4,2,2,5)]) for r in (block.get('qfqday') or block['day']))
    else:
        x=payload['chart']['result'][0]
        if x['meta']['symbol']!=instruments()[t] or x['meta']['currency']!=MARKETS[m][2]:
            raise ValueError('代码或币种冲突')
        q=x['indicators']['quote'][0]
        adj=x['indicators']['adjclose'][0]['adjclose']
        values=zip((datetime.fromtimestamp(ts,cal.tz).date().isoformat() for ts in x['timestamp']),
                   q['open'],q['high'],q['low'],q['close'],adj,q['volume'],strict=True)
    output={}
    for d,o,h,l,c,a,v in values:
        if not cal.is_session(d) or cal.session_close(d)>until:continue
        if not all(isinstance(p,(int,float)) and isfinite(p) and p>0 for p in (o,h,l,c,a)):continue
        if h+1e-4<max(c,o) or l-1e-4>min(c,o):
            alt=(checks or {}).get(d)
            if not alt or not matches(alt[3],c) or not matches(alt[0],o) or not alt[2]<=min(alt[0],alt[3])<=max(alt[0],alt[3])<=alt[1]:continue
            o,h,l,c=alt
            if notes is not None:notes.append([t,d,'开收盘一致，区间高低价用腾讯'])
        if d in output:raise ValueError('重复交易日')
        output[d]=(o,h,l,c,a,v)
    return output

def window(at):
    # Intersect completed exchange sessions, including different holidays and DST.
    def prior(day):
        for i in range(17):
            d=(day-timedelta(days=i)).isoformat()
            if all(calendar(m).is_session(d) and calendar(m).session_close(d)<=at for m in MARKETS):
                return d
        raise ValueError('未找到共同交易日')
    end=prior(at.astimezone(TZ).date())
    start=prior(datetime.fromisoformat(end).date()-relativedelta(months=3))
    return start,end

def stats(prices):
    if len(prices)<21 or not all(p>0 and isfinite(p) for p in prices):raise ValueError('价格不可用')
    moves=[b/a-1 for a,b in zip(prices,prices[1:])]
    peak=prices[0]
    dd=0
    for p in prices:
        peak=max(peak,p)
        dd=min(dd,p/peak-1)
    return dict(ret=100*(prices[-1]/prices[0]-1),recent=100*(prices[-1]/prices[-21]-1),
                dd=100*dd,vol=100*stdev(moves)*sqrt(252),maxMove=max(map(abs,moves))*100)

def aggregate(items):
    return dict(count=len(items),up=sum(r['ret']>0 for r in items),
        **{key:median(r[key] for r in items) for key in ('ret','recent','dd','excess')})

def fill_last(series,folder,refs,t,days,notes,at):
    ref=refs.get('closing',{}).get(t)
    last,prev=days[-1],days[-2]
    if not ref or last in series or prev not in series:return
    if ref['key'] not in ('us'+t+'.OQ','us'+t+'.N'):return
    received=datetime.fromisoformat(ref['retrieved'])
    if not calendar('US').session_close(last)<=received<=at:return
    quotes={v[0]:v for v in read_payload(folder,ref)['data'][ref['key']]['day']}
    if last not in quotes or prev not in quotes or abs(float(quotes[prev][2])-series[prev][3])>.001:return
    primary=read_payload(folder,refs[t])['chart']['result'][0]
    idx=next((i for i,ts in enumerate(primary['timestamp']) if datetime.fromtimestamp(ts,calendar('US').tz).date().isoformat()==last),None)
    if idx is None:return
    q=primary['indicators']['quote'][0]
    close=float(quotes[last][2])
    o,h,l=(q[k][idx] for k in ('open','high','low'))
    if q['close'][idx] is not None or not 0<l<=min(o,close)<=max(o,close)<=h:return
    series[last]=(o,h,l,close,None,q['volume'][idx])
    notes.append([t,last,'主源缺收盘，前收和区间核对后取腾讯收盘，调整价留空'])

def build(at,refs,folder):
    start,end=window(at)
    pool=universe()
    dates={m:[str(d.date()) for d in calendar(m).sessions_in_range(start,end)] for m in MARKETS}
    bars,errors,notes,checks={},{},[],{}
    for t in instruments():
        m=pool[t][0] if t in pool else t
        try:
            ref=refs[t]
            if ref.get('error'):raise ValueError(ref['error'])
            checks[t]=confirmations(folder,refs.get('checks',{}).get(t),t)
            series=as_bars(folder,ref,t,m,at,checks[t],notes)
            if m=='US':fill_last(series,folder,refs,t,dates[m],notes,at)
            missing=[day for day in dates[m] if day not in series]
            if missing:raise ValueError(f'缺 {len(missing)} 日，首缺 {missing[0]}')
            bars[t]=[series[day] for day in dates[m]]
        except (ValueError,TypeError,KeyError,IndexError,OSError) as exc:errors[t]=str(exc)[:100]
    if any(m not in bars for m in MARKETS):raise ValueError('缺基准 '+str(errors)[:160])
    benchmarks={}
    rows=[]
    for t in [*MARKETS,*pool]:
        if t not in bars:continue
        prices=[v[3] for v in bars[t]]
        s=stats(prices)
        if t in MARKETS:
            benchmarks[t]=dict(name=MARKETS[t][1],days=len(prices),start=prices[0],end=prices[-1],ret=s['ret'],recent=s['recent'])
            continue
        if t=='301398' and end>'2026-12-16':
            errors[t]='原分类待核，保留历史档案'
            continue
        m,n,sector=pool[t]
        if n==t:
            meta=read_payload(folder,refs[t])['chart']['result'][0]['meta']
            n=meta.get('shortName') or t
        if s['maxMove']>35:
            jumps=[i for i in range(1,len(prices)) if abs(prices[i]/prices[i-1]-1)>.35]
            if any(dates[m][j] not in checks[t] or not matches(checks[t][dates[m][j]][3],prices[j]) for i in jumps for j in (i-1,i)):
                errors[t]='单日价格变化超过 35%，待第二来源核对'
                continue
            for i in jumps:notes.append([t,dates[m][i],'单日变化超过 35%，腾讯前后收盘一致，原因未核实'])
        if t in FOCUS and end in checks[t]:
            alt=checks[t][end][3]
            if not matches(alt,prices[-1]):
                errors[t]='期末价与第二来源冲突，待核对复权'
                continue
            notes.append([t,end,'腾讯期末收盘一致'])
        v=[r[5] for r in bars[t][-21:]]
        ratio=v[-1]/median(v[:-1]) if all(a and a>0 for a in v) else None
        rows.append(dict(t=t,n=n,m=m,sector=sector,start=prices[0],end=prices[-1],**s,
             adjusted=100*(bars[t][-1][4]/bars[t][0][4]-1) if bars[t][-1][4] else None,volumeRatio=ratio,
             excess=s['ret']-benchmarks[m]['ret'],track='深研' if t in FOCUS else '基础池' if t in META else '扩展池'))
    if not rows:raise ValueError('缺有效价格')
    sectors={s:aggregate(group) for s in SECTORS if (group:=[r for r in rows if r['sector']==s])}
    markets={m:dict(benchmark=benchmarks[m],total=sum(x[0]==m for x in pool.values()),**aggregate(group))
             for m in MARKETS if (group:=[r for r in rows if r['m']==m])}
    metrics=dict(start=start,end=end,at=at.isoformat(timespec='seconds'),total=len(pool),errors=errors,
                 notes=notes,sectors=sectors,markets=markets,rows=rows,source=digest(refs))
    metrics['cash']=review(metrics)
    return metrics,bars,dates

def export(panel,bars,dates,refs,folder):
    folder.mkdir(parents=True,exist_ok=True)
    pool=universe()
    with (folder/'daily.csv').open('w',encoding='utf-8-sig',newline='') as f:
        w=csv.writer(f)
        w.writerow(['ticker','market','currency','session','open','high','low','close','adjusted_close','volume','source_id'])
        for t,values in bars.items():
            m=pool[t][0] if t in pool else t
            for d,v in zip(dates[m],values,strict=True):
                w.writerow([t,m,MARKETS[m][2],d,*v[:5],v[5] if t not in MARKETS else '',refs[t]['sha256']])
    with (folder/'screen.csv').open('w',encoding='utf-8-sig',newline='') as f:
        w=csv.DictWriter(f,fieldnames=list(panel['rows'][0]))
        w.writeheader()
        w.writerows(panel['rows'])
    atomic(folder/'sources.json',refs)
    atomic(folder/'panel.json',panel)

def latest():
    path=HOME/'quarter'/'latest.json'
    try:
        packet=json.loads(path.read_text(encoding='utf8'))
        fingerprint=packet.pop('id')
        if not isinstance(packet,dict) or digest(packet)!=fingerprint:return None
        return dict(packet,id=fingerprint)
    except (OSError,KeyError,TypeError,ValueError,AttributeError):return None

def eligible(p):
    return (all(m in p['markets'] and p['markets'][m]['count']>=.9*p['markets'][m]['total'] for m in MARKETS)
            and set(FOCUS)<={r['t'] for r in p['rows']} and len(p['sectors'])==len(SECTORS))

def publish(at=None,refresh=False):
    at=at or now()
    folder=directory(at)
    refs=collect(at,refresh)
    from .quarter_feed import close_checks
    refs['closing']=close_checks(folder,refs,window(at)[1])
    panel,bars,days=build(now(),refs,folder)
    panel['id']=digest(panel)
    target=folder/panel['id'][:16]
    export(panel,bars,days,refs,target)
    if not eligible(panel):raise ValueError('覆盖不足，保留上一版')
    old=latest()
    if old and old['end']>panel['end']:raise ValueError('拒绝日期回退')
    atomic(HOME/'quarter'/'latest.json',panel)
    if HOME==ROOT/'.state' and (ROOT/'dist').is_dir():
        atomic(ROOT/'dist'/'quarter.json',panel)
    return panel,target

def verify(folder):
    # Use archived sources only. Never refresh or write a new snapshot during replay.
    panel=json.loads((folder/'panel.json').read_text(encoding='utf8'))
    identity=panel.pop('id')
    refs=json.loads((folder/'sources.json').read_text(encoding='utf8'))
    if digest(panel)!=identity or digest(refs)!=panel['source']:raise ValueError('历史证据校验失败')
    fresh,bars,dates=build(datetime.fromisoformat(panel['at']),refs,folder.parent)
    if digest(fresh)!=identity:raise ValueError('复算结果不一致，请核对代码与名单版本')
    checks={}
    for t in FOCUS:
        extra=confirmations(folder.parent,refs.get('checks',{}).get(t),t)
        days=dates[META[t][0]]
        checks[t]=[sum(d in extra and matches(extra[d][3],r[3]) for d,r in zip(days,bars[t],strict=True)),len(days)]
    with (folder/'daily.csv').open('r',encoding='utf-8-sig',newline='') as data:
        stored=list(csv.DictReader(data))
    pool=universe()
    expected={(t,d):v for t,series in bars.items() for d,v in zip(dates[pool[t][0] if t in pool else t],series,strict=True)}
    for line in stored:
        t=line['ticker']
        v=expected.pop((t,line['session']))
        if any((float(line[k]) if line[k] else None)!=price for k,price in zip(('open','high','low','close','adjusted_close'),v[:5],strict=True)):
            raise ValueError('日线导出价格不匹配')
        if line['source_id']!=refs[t]['sha256']:raise ValueError('日线来源不匹配')
    if expected:raise ValueError('导出遗漏日线')
    return dict(id=identity,records=len(stored),checks=checks)

def daily():
    at=now()
    path=HOME/'quarter'/'status.json'
    path.parent.mkdir(exist_ok=True,parents=True)
    old=latest()
    if old and old['end']==window(at)[1]:return
    status=json.loads(path.read_text(encoding='utf8')) if path.exists() else {}
    tries=status.get('tries',0) if status.get('day')==str(at.date()) else 0
    if tries>=2 or (tries and at.timestamp()-status['time']<3600):return
    record=dict(day=str(at.date()),time=at.timestamp(),tries=tries+1,state='started')
    atomic(path,record)
    try:
        panel,_=publish(at,refresh=bool(tries))
        record.update(state='ok',end=panel['end'],id=panel['id'])
    except Exception as exc:
        record.update(state='failed',error=type(exc).__name__)
    atomic(path,record)

def context(at):
    p=latest()
    if not p or datetime.fromisoformat(p['at'])>at or p['end']!=window(at)[1]:return {}
    evidence={}
    for r in p['rows']:
        if r['t'] not in FOCUS:continue
        cash=p.get('cash',{}).get(r['t'])
        values={k:round(r[k],2) for k in ('ret','recent','dd','excess')}
        evidence[r['t']]=dict(start=p['start'],end=p['end'],panel=p['id'],prices=values,
            benchmark=p['markets'][r['m']]['benchmark']['name'],
            limits='原币收盘价变动%、20日变动%、最大回撤%、当地基准差百分点。现金流为前九个月及滚动四季，亿元。假设仅供研究，禁止用于定价成交。',
            cash=cash)
    return evidence

def answer(q,p):
    if not p:return '还没有通过核验的三个月快照。'
    if '现金流' in q and not p['cash']:return '滚动财报已过核验期，请先核对新披露。'
    selected=[r for r in p['rows'] if r['sector'] in q or (r['n'] and r['n']!=r['t'] and r['n'] in q) or
              re.search(r'(?<![A-Z0-9])'+re.escape(r['t'])+r'(?![A-Z0-9])',q.upper())]
    lines=[f"{p['start']} 至 {p['end']}　{p['id'][:12]}　原币收盘价，不含分红与汇率。"]
    if not selected and '现金流' in q:selected=[r for r in p['rows'] if r['t'] in FOCUS]
    if not selected or any(s in q for s in p['sectors']):
        for s,v in p['sectors'].items():
            if not selected or s in q:
                lines.append(f"{s}　{v['count']} 只，中位数 {v['ret']:+.2f}%，近 20 日 {v['recent']:+.2f}%。")
    if len(selected)>10:lines.append(f'匹配 {len(selected)} 只，按基准差展示前 10 只。完整名单见行业研究。')
    for r in sorted(selected,key=lambda row:-row['excess'])[:10]:
        lines.append(f"{r['t']}　{r['ret']:+.2f}%，相对当地基准 {r['excess']:+.2f} 个百分点，最大回撤 {r['dd']:.2f}%。")
        c=p['cash'].get(r['t'])
        if c:lines.append(f"截至 {c['period']} 滚动四季自由现金流 {c['ttm']:.2f} 亿{c['unit']}。{c['thesis']}")
    return chr(10).join(lines)

if __name__=='__main__':
    import sys
    if '--verify' in sys.argv:
        from pathlib import Path
        print(verify(Path(sys.argv[sys.argv.index('--verify')+1])))
        sys.exit()
    panel,target=publish(refresh='--refresh' in sys.argv)
    print(panel['start'],panel['end'],len(panel['rows']),panel['errors'],target)
    print(answer('现金流',panel))
