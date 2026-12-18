"""Forward paper portfolios. No broker API, no synthetic fallbacks."""
from datetime import datetime,timedelta
from math import floor,isfinite
from copy import deepcopy
import json
from .market import FOCUS,digest,META
from .ledger import initial,LOT,mark,simulate,attribution
from .sessions import opening,exchange,session_date,fresh

def empty():
    return dict(books={k:initial() for k in ['AI','CIO']},orders=[],checks=[],last=None)

def signed_vote(company):
    voices=company['voices']
    if [v['role'] for v in voices]!=['行业研究员','公司分析师','反方审查员','投资委员会','独立风险审查']:
        raise ValueError('研究或签核缺失')
    try:
        vote=json.loads(voices[3]['text'])
        review=json.loads(voices[4]['text'])
        if not isinstance(vote,dict) or not isinstance(review,dict):raise ValueError()
        if review['approved'] is not True or review['ticker']!=company['t']:raise ValueError()
        if vote['ticker']!=company['t'] or vote['action'] not in ('BUY','ADD','SELL','REDUCE','WATCH','AVOID','DEFER','HOLD'):raise ValueError()
        if vote['action'] in ('HOLD','WATCH','AVOID','DEFER'):return None
        if vote['sleeve'] not in ('核心','卫星') or not isinstance(vote['reason'],str) or not vote['reason'].strip():raise ValueError()
        if type(vote['lots']) is not int or not 1<=vote['lots']<=10000:raise ValueError()
        if not isinstance(review['reason'],str) or not review['reason'].strip():raise ValueError()
    except (ValueError,TypeError,KeyError):raise ValueError('无有效签核或风控否决') from None
    return vote

def decide(state,order_id,action,qty,at):
    o=next((o for o in state['orders'] if o['id']==order_id),None)
    if not o or o['CIO']['status']!='待审批':raise ValueError('提案不存在或已处理')
    if at>=datetime.fromisoformat(o['due']):raise ValueError('审批已到期')
    if action=='拒绝':
        qty=0
    elif action=='批准':qty=o['qty']
    elif action!='修改' or type(qty)!=int or qty*o['qty']<=0 or abs(qty)>abs(o['qty']) or qty%LOT[o['t']]:
        raise ValueError('只允许同向缩量，须满足交易单位')
    o['CIO']=dict(status='拒绝' if not qty else '待开盘',qty=qty,action=action,at=at.isoformat())

def expire(state,at):
    for o in state['orders']:
        if o['CIO']['status']=='待审批' and at>=datetime.fromisoformat(o['due']):
            o['CIO']=dict(status='未回复失效',qty=0)

def prices(symbols,snap,at):
    px,fx={},{}
    for t in symbols:
        rows=[v for v in snap['bars'].get(t,[]) if v['ts']<=at.timestamp()]
        if not rows:raise ValueError('缺持仓行情')
        last=max(rows,key=lambda a:a['ts'])
        if not fresh(t,last['ts'],at):raise ValueError('行情过期')
        px[t]=last['p']
        fx[t]=exchange(t,snap['fx'],at)
    return px,fx

def settle(state,snap,at,control=None):
    control=control or {}
    expire(state,at)
    for o in sorted(state['orders'],key=lambda o:o['due']):
        due=datetime.fromisoformat(o['due'])
        if at<due:continue
        t=o['t']
        for name,book in state['books'].items():
            rec=o[name]
            if rec['status']!='待开盘':continue
            if name=='AI':
                if not authorized(control,o):
                    rec.update(status='未授权失效')
                    continue
                if rec['qty']>0 and control.get('blocked'):
                    rec.update(status='风控阻断',message='组合风险或证据异常')
                    continue
            try:
                if at-due>timedelta(hours=24):
                    rec.update(status='报价窗口已过')
                    continue
                bar=next((r for r in snap['bars'].get(t,[]) if session_date(t,r['ts'])==session_date(t,due.timestamp())
                          and due.timestamp()<=r['ts']<=at.timestamp() and (r['vol'] or 0)>0),None)
                if not bar:raise ValueError('无当日有效开盘')
                # Never value other positions at a close published after this opening.
                prices_at_order=o.get('quotes',{}).get(name,o)
                px,fx=deepcopy(prices_at_order['px']),deepcopy(prices_at_order['fx'])
                if not set(book['positions']).issubset(px):raise ValueError('持仓已变，需重新审查')
                px[t]=bar['open']
                fx[t]=exchange(t,snap['fx'],due)
                order=dict(t=t,qty=rec['qty'],id=o['id'],sleeve=o['sleeve'])
                state['books'][name]=simulate(book,order,px,fx,o['due'])
                rec.update(status='已成交',price=px[t],fx=fx[t])
            except ValueError as e:
                rec['message']=str(e)
                if str(e) not in ('无当日有效开盘','缺有效汇率'):rec.update(status='风控阻断')
    for book in state['books'].values():
        try:
            mark(book,*prices(book['positions'],snap,at))
            book['asOf']=at.isoformat()
            book['notice']='强制复核' if book['drawdown']>=.20 else '回撤预警' if book['drawdown']>=.12 else ''
            book['curve']=(book['curve']+[book['nav']])[-512:]
        except ValueError as e:book['notice']=str(e)

def authorized(control,o):
    return control.get('mode')=='enabled' and bool(control.get('epoch')) and o.get('epoch')==control['epoch']


def gate(snap,c,vote,at,qty,book):
    t=c['t']
    if t not in FOCUS or not c.get('evidence'):raise ValueError('缺冻结研究证据')
    if any(v.get('source')!=c['evidence'] for v in c['voices'][:3]):raise ValueError('研究引用不符')
    refs=[v.get('source') for v in c['voices'][3:]]
    if not all(refs) or refs!=c.get('signatures'):raise ValueError('投委会或风控引用不符')
    trigger=snap.get('trigger')
    if trigger and (trigger['expires']<=at.isoformat() or t not in trigger['targets']):
        raise ValueError('事件过期或标的不匹配')
    def quantities(b):return {k:(v['qty'],v['sleeve']) for k,v in b['positions'].items()}
    if quantities(snap['portfolio'])!=quantities(book) or snap['portfolio']['cash']!=book['cash']:
        raise ValueError('持仓或资金已变化，需重新审议')
    held=book['positions'].get(t,{}).get('qty',0)
    if not {'BUY':held==0,'ADD':held>0,'SELL':held==-qty,'REDUCE':held>-qty>0}.get(vote['action']):
        raise ValueError('动作与实际仓位不符')
    v=snap.get('valuation',{}).get(t,{})
    if (not v.get('snapshot') or not v.get('forward12') or not v.get('price') or len(v.get('values',[]))!=3
        or not all(x and isfinite(x) and x>0 for x in v['values'])
        or not 0<(at.date()-datetime.fromisoformat(v['asOf']).date()).days<=5):
        raise ValueError('估值、预测或情景证据不足')
    if not 0<=(at.date()-datetime.fromisoformat(c['filing']['published']).date()).days<=180:
        raise ValueError('披露日期不可用')
    if not c['filing'].get('current') or not c['filing'].get('url'):raise ValueError('缺本轮核验财报')
    if trigger and trigger['kind']!='filing' and not trigger.get('verified'):
        raise ValueError('外部信息原文待核，暂缓执行')
    if trigger and trigger['kind']=='price':
        observed=next((r for r in snap['rows'] if r['t']==t),{})
        if not any(x.get('session')==observed.get('session') and x.get('price') and
                   abs(observed['p']/x['price']-1)<.02 for x in trigger.get('facts',[])):
            raise ValueError('异动尚未由独立行情确认')
    if trigger and trigger['kind']=='filing' and (t not in trigger['direct'] or
            c['filing']['published']<trigger['published'][:10] or not v.get('period') or
            v['period']<c['filing']['period'][-10:]):
        raise ValueError('新披露尚未核验')


def advance(state,out,at,resume=False,control=None):
    repeated=state['last']==out['hash']
    if repeated and not resume:return
    snap=out['snap']
    if snap.get('mode')!='live' or 'bars' not in snap:return
    if digest(snap)!=out['hash']:raise ValueError('行情版本冲突')
    if not repeated:settle(state,snap,at,control)
    state['checks']=[]
    for c in out['companies']:
        t=c['t']
        try:
            vote=signed_vote(c)
            if not vote:raise ValueError('不交易 · '+str(json.loads(c['voices'][3]['text']).get('reason','投委会决定观望')))
            if not 0<=(at-datetime.fromisoformat(snap['at'])).total_seconds()<=1200:raise ValueError('提案快照过期')
            due=opening(t,at)
            if due-at>timedelta(hours=18):raise ValueError('非本次市场审批窗口')
            identity=digest([t,due.isoformat()])
            if any(o['id']==identity for o in state['orders']):raise ValueError('本次开盘已有提案')
            qty=LOT[t]*vote['lots']*(1 if vote['action'] in ('BUY','ADD') else -1)
            gate(snap,c,vote,at,qty,state['books']['AI'])
            if qty>0 and (control or {}).get('blocked'):raise ValueError('组合风险暂停新增敞口')
            symbols={t}.union(state['books']['AI']['positions'])
            px,fx=prices(symbols,snap,at)
            if qty>0:
                if c['filing'].get('current') is False or (at.date()-datetime.fromisoformat(c['filing']['published']).date()).days not in range(181):
                    raise ValueError('披露超过 180 天，暂缓新增风险')
            order=dict(id=identity,t=t,qty=qty,sleeve=vote['sleeve'])
            simulate(state['books']['AI'],order,px,fx,'preflight')
            cio=dict(qty=0,status='待审批')
            quotes={}
            try:
                hp,hf=prices({t}.union(state['books']['CIO']['positions']),snap,at)
                simulate(state['books']['CIO'],order,hp,hf,'preflight')
                quotes['CIO']=dict(px=hp,fx=hf)
            except ValueError as e:cio=dict(qty=0,status='风控阻断',message=str(e))
            epoch=snap.get('epoch')
            active=authorized(control or {},{'epoch':epoch})
            state['orders'].append(dict(**order,px=px,fx=fx,epoch=epoch,quotes=quotes,event=snap.get('trigger',{}).get('id'),due=due.isoformat(),created=at.isoformat(),
                source=out['hash'],reason=vote['reason'],AI=dict(qty=qty,status='待开盘' if active else '未授权失效'),CIO=cio))
            message='签核通过，等待开盘' if active else 'AI 自动模拟未授权，仅供人工审批'
        except (ValueError,KeyError,IndexError,OverflowError,TypeError) as e:
            message=str(e)[:120] or '市场日历或证据不足'
        c['decision']=message
        state['checks'].append(dict(t=t,reason=message))
    state['last']=out['hash']

def public(state,at):
    result=deepcopy(state)
    expire(result,at)
    for b in result['books'].values():b.update(attribution(b))
    return result
