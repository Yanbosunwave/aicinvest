"""COO: deterministic event work before any separately authorized model call."""
import json
from datetime import datetime,timedelta
from statistics import stdev,correlation,mean,StatisticsError
from . import events as ev, valuation,profiles,quarter,filings,paper
from .market import FOCUS,digest,now
from .ledger import CAPITAL
from .sessions import exchange,fresh


def metrics(c,at):
    state=ev.read(c,'paper',paper.empty())
    snap=ev.read(c,'live',{}).get('snap',{})
    marks={r['t']:json.loads(r['data']) for r in c.execute('select * from marks')}
    output={}
    for name,b in state['books'].items():
        values={}
        sectors={}
        markets={}
        issues=[]
        for t,p in b['positions'].items():
            try:
                r=marks[t]
                if not fresh(t,datetime.fromisoformat(r['stamp']).timestamp(),at):raise ValueError()
                v=p['qty']*r['price']*exchange(t,snap['fx'],at)
                values[t]=v
                m=r['m']
                markets[m]=markets.get(m,0)+v
                s=p['sector']
                sectors[s]=sectors.get(s,0)+v
            except (KeyError,ValueError,TypeError):issues.append(t+'报价或汇率缺失')
        nav=None if issues else sum(values.values())+b['cash']
        dd=None
        if nav:
            peak=max(b['peak'],ev.read(c,'peak:'+name,0),nav)
            ev.put(c,'peak:'+name,peak)
            dd=1-nav/peak
            if dd>=.20:issues.append('回撤强制复核')
            elif dd>=.12:issues.append('回撤预警')
            if b['cash']<.10*nav:issues.append('现金低于10%')
            for obj,cap in [(values,.15),(sectors,.35)]:
                for k,v in obj.items():
                    if v>nav*cap:issues.append(k+'超限')
            for sleeve,cap in [('核心',.63),('卫星',.27)]:
                if sum(values[t] for t,p in b['positions'].items() if p['sleeve']==sleeve)>nav*cap:issues.append(sleeve+'超限')
        bench={t:marks[t]['price'] for t in ('sh000300','hkHSI','us.INX') if t in marks}
        out=dict(nav=nav,issues=issues,drawdown=dd,cash=b['cash']/nav if nav else None,
                 stocks=values,markets=markets,sectors=sectors,benchmark=bench,
                 liquidity={t:marks.get(t,{}).get('volume') for t in b['positions']},
                 fxStress=-.05*sum(markets.get(m,0) for m in ('US','HK')) if nav else None,
                 stress=-.20*sum(values.values()) if nav else None)
        c.execute('insert or replace into track values(?,?,?)',(str(at.date()),name,ev.encode(out)))
        output[name]=out
    result=dict(at=at.isoformat(),books=output)
    ev.put(c,'risk',result)
    return result


def attribution(c,name,book):
    series=[json.loads(r[0]) for r in c.execute('select data from track where book=? order by day',[name])]
    pairs=[(a,b) for a,b in zip(series,series[1:]) if a['nav'] and b['nav']]
    moves=[b['nav']/a['nav']-1 for a,b in pairs]
    valid=[(a,b) for a,b in pairs if len(a['benchmark'])==len(b['benchmark'])==3]
    diff=[100*(b['nav']/a['nav']-mean(b['benchmark'][t]/p for t,p in a['benchmark'].items())) for a,b in valid]
    def corr(x,y):
        try:return round(correlation(x,y),4) if len(x)>=5 else None
        except StatisticsError:return None
    net={t:p['pnl'] for t,p in book['positions'].items()}
    for f in book['fills']:
        if f['qty']<0:net[f['t']]=net.get(f['t'],0)+f['realized']
    sectors={}
    for t,v in net.items():
        s=ev.CAT[t]['sector']
        sectors[s]=round(sectors.get(s,0)+v,2)
    return dict(days=len(moves),stocks=net,sectors=sectors,returnPct=100*(book['nav']/CAPITAL-1),
                cost=sum(f['cost'] for f in book['fills']),volatility=stdev(moves) if len(moves)>=2 else None,
                drawdown=max((r['drawdown'] for r in series if r['drawdown'] is not None),default=None),
                excessPP=mean(diff) if diff else None,
                correlation=corr([b['nav']/a['nav'] for a,b in valid],
                                 [mean(b['benchmark'][t]/p for t,p in a['benchmark'].items()) for a,b in valid]))


def thesis(c,t,at,event,pack,q,files):
    r=pack.get(t,{})
    b=r.get('base',{})
    quote=q.get(t,{})
    facts=(files.get(t,{}).get('periods') or [{}])[0]
    seed=ev.CAT[t]
    forecast=(r.get('earnings') or [None])[0]
    factors=dict(value=r.get('mos'),growth=facts.get('revenueYoY'),quality=facts.get('margin'),
                 roic=b.get('roicTTM'),economicProfit=b.get('economicProfit'),
                 momentum=quote.get('recent'),risk=quote.get('dd'),relative=quote.get('excess'))
    error=None
    for prev in c.execute('select data from thesis where t=? order by stamp desc limit 30',[t]):
        old=json.loads(prev[0])
        if not old.get('period') or not r.get('period') or not (old.get('forecast') or {}).get('net'):continue
        days=(datetime.fromisoformat(r['period'])-datetime.fromisoformat(old['period'])).days
        if 355<=days<=375 and r.get('unit')==old['unit'] and b.get('profit') is not None:
            error=b['profit']/old['forecast']['net']-1
            break
    data=dict(view=r.get('decision','缺估值，暂缓'),hypothesis=seed['question'],track=seed['angle'],
        support=dict(factors=factors,period=facts.get('end'),source=files.get(t,{}).get('source')),
        against=r.get('reason','缺估值依据'),invalidate='若现金流转负或订单未转化为收入，暂停加仓并复核',
        next='新财报、异常价格或产业政策发布',wacc=b.get('wacc'),period=r.get('period'),
        forecast=forecast,unit=r.get('unit'),error=error,multiples=r.get('multiples'),values=[x['value'] for x in r.get('scenarios',[])])
    c.execute('insert or ignore into thesis values(?,?,?,?,?)',(t,digest([data,event]),at.isoformat(),event,ev.encode(data)))
    return data


def datasets():
    v=valuation.latest() or {}
    q=quarter.latest() or {}
    return ({r['t']:r for r in v.get('rows',[])},{r['t']:r for r in q.get('rows',[])},
            (profiles.read_files() or {}).get('files',{}))


def analyze(c,row,at,cache):
    eid=row['id']
    impact=row['impact']
    active=row['expires']>at.isoformat()
    targets=impact['targets']
    reports={}
    original=None
    if active and row['kind']=='policy':
        from .policy import verify
        src=c.execute("select raw from evidence where event=? and source='BIS' limit 1",[eid]).fetchone()
        if src:original=verify(json.loads(src[0]))
    if active and row['kind']=='filing':
        for t in set(impact['direct']) & set(FOCUS):
            reports[t]=filings.latest(t)
        # Avoid repeated universe refreshes when the same feed replays many filings.
        if ev.read(c,'financial_due',0)<=at.timestamp():
            profiles.refresh()
            valuation.refresh()
            ev.put(c,'financial_due',at.timestamp()+3600)
            cache.clear()
    if not cache:cache.extend(datasets())
    c.execute('BEGIN IMMEDIATE')
    if row['level']==4:risk=metrics(c,at)
    else:risk=ev.read(c,'risk')
    notes={}
    for t in set(impact['direct']+targets):
        notes[t]=thesis(c,t,at,eid,*cache)
    links=[dict(x) for x in c.execute("""select distinct i.id,i.title from inbox i where stamp>=? and id!=?
        and kind in ('announcement','news','overseas','filing') and exists
        (select 1 from json_each(i.impact,'$.direct') where value in (select value from json_each(?)))
        order by stamp desc limit 8""",((at-timedelta(days=7)).isoformat(),eid,ev.encode(impact['direct'])))]
    note='历史补录，不触发交易' if not active else '线索已归档，待原文验证'
    if original and original['verified']:note='已匹配原文机构与编号，待核行业影响'
    if active and row['kind']=='price':note='存在同期线索，因果待核' if links else '未匹配公告，不能推断基本面变化'
    if active and row['kind']=='risk':note='暂停新增风险，复核超限仓位及减仓情景'
    if active and row['level']>=3 and targets:
        c.execute("insert or ignore into jobs values(?,?,'Waiting',0,?,?,?)",
                  (eid,'committee',at.isoformat(),at.isoformat(),ev.encode(dict(note='等待授权、完整密钥及预算'))))
    ev.finish(c,row,'local',at,dict(note=note,original=original,related=links,financial=reports,risk=risk,
        firms=list(notes),review={t:notes[t] for t in targets if t in notes}))
    c.commit()


def drain(c,limit=40):
    cache=[]
    for _ in range(limit):
        row=ev.claim(c,'local',now())
        if not row:break
        try:analyze(c,row,now(),cache)
        except Exception as exc:
            c.rollback()
            ev.finish(c,row,'local',now(),dict(note=type(exc).__name__),'Retrying')


def committee(c):
    from .agents import HOST,configured
    from .app import run
    if not all(configured(k) for k in HOST):return
    if ev.read(c,'lease',{}).get('until',0)>now().timestamp():return
    row=ev.claim(c,'committee',now())
    if not row:return
    trigger=dict(id=row['id'],level=row['level'],kind=row['kind'],expires=row['expires'],**row['impact'])
    # Raw external prose is never inserted into model instructions.
    trigger['reason']=row['reason']
    local=json.loads(c.execute("select result from jobs where event=? and stage='local'",[row['id']]).fetchone()[0])
    trigger['original']=local.get('original')
    trigger['facts']=[]
    for src in c.execute('select raw,verification from evidence where event=? limit 4',[row['id']]):
        item=json.loads(src['raw'])
        trigger['facts'].append({k:item.get(k) for k in ('source','verification','change','price','session','stamp','url','document')})
    trigger['verified']=row['kind']=='risk' or (row['kind']=='price' and any(
        r.get('change') is not None for r in trigger['facts']))
    trigger['published']=c.execute('select published from evidence where event=? order by received limit 1',[row['id']]).fetchone()[0]
    try:
        result=run('live','event-'+row['id'],trigger)
        if result is None:ev.finish(c,row,'committee',now(),dict(note='执行器占用'),'Retrying')
        else:ev.finish(c,row,'committee',now(),result,'Completed' if result['complete'] else 'Blocked')
    except Exception as exc:
        ev.finish(c,row,'committee',now(),dict(note=type(exc).__name__),'Blocked')
