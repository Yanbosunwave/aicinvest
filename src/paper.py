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
        if vote['ticker']!=company['t'] or vote['action'] not in ('BUY','SELL','HOLD'):raise ValueError()
        if vote['action']=='HOLD':return None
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

def settle(state,snap,at):
    expire(state,at)
    for o in sorted(state['orders'],key=lambda o:o['due']):
        due=datetime.fromisoformat(o['due'])
        if at<due:continue
        t=o['t']
        for name,book in state['books'].items():
            rec=o[name]
            if rec['status']!='待开盘':continue
            try:
                if at-due>timedelta(hours=24):
                    rec.update(status='报价窗口已过')
                    continue
                bar=next((r for r in snap['bars'].get(t,[]) if session_date(t,r['ts'])==session_date(t,due.timestamp())
                          and due.timestamp()<=r['ts']<=at.timestamp() and (r['vol'] or 0)>0),None)
                if not bar:raise ValueError('无当日有效开盘')
                # Never value other positions at a close published after this opening.
                px,fx=deepcopy(o['px']),deepcopy(o['fx'])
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

def advance(state,out,at,resume=False):
    repeated=state['last']==out['hash']
    if repeated and not resume:return
    snap=out['snap']
    if snap.get('mode')!='live' or 'bars' not in snap:return
    if digest(snap)!=out['hash']:raise ValueError('行情版本冲突')
    if not repeated:settle(state,snap,at)
    state['checks']=[]
    for c in out['companies']:
        t=c['t']
        try:
            vote=signed_vote(c)
            if not vote:raise ValueError('投委会决定观望')
            if not 0<=(at-datetime.fromisoformat(snap['at'])).total_seconds()<=1200:raise ValueError('提案快照过期')
            due=opening(t,at)
            if due-at>timedelta(hours=18):raise ValueError('非本次市场审批窗口')
            identity=digest([t,due.isoformat()])
            if any(o['id']==identity for o in state['orders']):raise ValueError('本次开盘已有提案')
            qty=LOT[t]*vote['lots']*(1 if vote['action']=='BUY' else -1)
            symbols={t}.union(*(set(b['positions']) for b in state['books'].values()))
            px,fx=prices(symbols,snap,at)
            if vote['action']=='BUY':
                if c['filing'].get('current') is False or (at.date()-datetime.fromisoformat(c['filing']['published']).date()).days not in range(181):
                    raise ValueError('披露超过 180 天，暂缓新增风险')
            order=dict(id=identity,t=t,qty=qty,sleeve=vote['sleeve'])
            simulate(state['books']['AI'],order,px,fx,'preflight')
            cio=dict(qty=0,status='待审批')
            try:simulate(state['books']['CIO'],order,px,fx,'preflight')
            except ValueError as e:cio=dict(qty=0,status='风控阻断',message=str(e))
            state['orders'].append(dict(**order,px=px,fx=fx,due=due.isoformat(),created=at.isoformat(),
                source=out['hash'],reason=vote['reason'],AI=dict(qty=qty,status='待开盘'),CIO=cio))
            message='签核通过，等待开盘'
        except (ValueError,KeyError,IndexError,OverflowError) as e:
            message=str(e)[:120] or '市场日历或证据不足'
        c['decision']=message
        state['checks'].append(dict(t=t,reason=message))
    state['last']=out['hash']

def public(state,at):
    result=deepcopy(state)
    expire(result,at)
    for b in result['books'].values():b.update(attribution(b))
    return result
