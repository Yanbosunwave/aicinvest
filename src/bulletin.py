"""One row per Beijing day. Half-open periods end at the evening close."""
from datetime import datetime,timedelta,time,date
import json
from . import events as ev,market


def between(c,table,source,start,end):
    return [dict(x) for x in c.execute(f'select * from {table} where {source}>=? and {source}<? order by {source}',(start,end))]


def build(c,start,end,late=False):
    pulses=between(c,'pulses','stamp',start,end)
    records=between(c,'inbox','stamp',start,end)
    decisions=between(c,'review','stamp',start,end)
    calls=between(c,'calls','stamp',start,end)
    sessions={}
    tickers=set()
    risks=[]
    trades=[]
    faults=set()
    for p in pulses:
        d=json.loads(p['data'])
        if p['kind']=='quotes':
            tickers.update(d['t'])
            sessions.setdefault(d['m'],set()).update(d['sessions'])
        if p['kind']=='risk':risks.append(d)
        if p['kind']=='failure':faults.add(d['source'])
        if p['kind']=='settle':trades.extend(d['fills'])
    for call in calls:
        status=c.execute('select status from spend where rowid=?',[call['uid']]).fetchone()
        if not status or status[0]!='ok':faults.add('模型')
    important=[dict(id=r['id'],title=r['title'],level=r['level']) for r in records if r['level']>=3 and r['expires']>r['stamp']]
    decoded=[(r,json.loads(r['record'])) for r in decisions]
    actual=[(r,d) for r,d in decoded if d['signed'] or d.get('voices') or d.get('researchAttempted')]
    done={r['t'] for r,d in actual if d['signed']}
    incomplete=any(not d['signed'] for r,d in actual)
    settled=any(p['kind']=='settle' for p in pulses)
    issues=any(any(r['issues'].values()) for r in risks)
    alert='曾触发组合风险预警' if issues else '已查持仓' if risks else '持仓检查缺报'
    research=f'{len(done)}只完成审议' if done else ('审议未齐' if incomplete else '本期未发起模型审议')
    if incomplete and done:research+='，另有缺签'
    first=f'本期跟踪{len(tickers)}只证券' if tickers else '本期行情覆盖待核'
    event=f'新增{len(important)}项重要事件' if important else ('未见新重大事件' if sessions or records else '事件监测缺报')
    execution=f'模拟成交{len(trades)}笔' if trades else ('模拟未成交' if settled else '撮合缺报')
    pieces=[first,event,research,execution,alert]
    if faults:pieces.append('有调用异常' if '模型' in faults else '有采集异常')
    body='，'.join(pieces)+'。'
    if len(body)>60:body=body.replace('本期','').replace('重要事件','要闻').replace('完成审议','已审').replace('组合风险预警','预警').replace('新增','')
    if len(body)<40:body=body[:-1]+'，详见当日工作记录。'
    return body,dict(late=late,sessions={k:sorted(v) for k,v in sessions.items()},failures=sorted(faults),
        important=important,decisions=[dict(id=r['id'],t=r['t'],action=r['action']) for r,d in actual],trades=trades,
        researchRecords=len(actual),skippedEmptyRefreshes=len(decisions)-len(actual),
        pulses=len(pulses),riskChecks=len(risks),symbols=sorted(tickers),events=len(records),calls=len(calls))


def close_day(c,at,evening=False):
    today=at.date()
    last=c.execute('select day,cutoff from daily order by day desc limit 1').fetchone()
    if last:
        day=date.fromisoformat(last[0])+timedelta(days=1)
        start=last[1]
    else:
        first=c.execute('select min(stamp) from (select stamp from pulses union all select stamp from inbox union all select stamp from review)').fetchone()[0]
        if not first:return
        day=date.fromisoformat(first[:10])
        start=datetime.combine(day,time(),market.TZ).isoformat()
    while day<=today:
        cutoff=datetime.combine(day,time(20,30),market.TZ)
        if day==today:
            if at<cutoff or (not evening and at<cutoff+timedelta(minutes=15)):return
            if not evening and ev.read(c,'lease',{}).get('until',0)>at.timestamp():return
            cutoff=at
        end=cutoff.isoformat()
        c.execute('BEGIN IMMEDIATE')
        body,detail=build(c,start,end,day<today or (not evening and at.hour>=21))
        c.execute('insert or ignore into daily values(?,?,?,?,?)',(str(day),start,end,body,ev.encode(detail)))
        row=c.execute('select * from daily where day=?',[str(day)]).fetchone()
        c.commit()
        archive=market.HOME/'briefs'
        archive.mkdir(exist_ok=True)
        path=archive/(str(day)+'.md')
        if not path.exists():
            path.write_text(f"# {day}｜智研资本每日简报\n\n{row['body']}\n\n北京时间 {row['start']} 至 {row['cutoff']}（不含）\n\n"
                +'\n```json\n'+json.dumps(json.loads(row['detail']),ensure_ascii=False,indent=2)+'\n```\n',encoding='utf8')
        start=row['cutoff']
        day+=timedelta(days=1)
