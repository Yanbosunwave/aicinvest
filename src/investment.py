"""Research context, immutable decision records and explicit simulation authority."""
import secrets,json
from . import events as ev,workflow,paper
from .market import FOCUS,now,digest
from .sessions import session_date

OFF={'mode':'closed','epoch':None}


def switch(c,mode,at):
    if mode not in ('enabled','paused','closed'):raise ValueError('未知授权状态')
    c.execute('BEGIN IMMEDIATE')
    ctrl=ev.read(c,'authority',OFF)
    if ctrl['mode']!=mode:
        ctrl=dict(mode=mode,epoch=secrets.token_hex(16) if mode=='enabled' else None,at=at.isoformat())
        state=ev.read(c,'paper',paper.empty())
        for o in state['orders']:
            if o['AI']['status']=='待开盘':o['AI'].update(status='未授权失效')
        ev.put(c,'paper',state)
        ev.put(c,'authority',ctrl)
        ev.pulse(c,at,'control',ctrl)
    c.commit()
    return ctrl


def attach(c,snap,trigger):
    book=ev.read(c,'paper',paper.empty())['books']['AI']
    snap['portfolio']={k:book[k] for k in ('nav','cash','positions','drawdown')}
    snap['epoch']=ev.read(c,'authority',OFF)['epoch']
    snap['alternatives']={k:[v.get('price'),v.get('values'),v.get('decision')] for k,v in snap.get('valuation',{}).items()}
    snap['signals']=dict(risk=ev.read(c,'risk'),events=[],thesis={})
    for r in c.execute('select kind,level,impact,reason from inbox where level>=3 and expires>? order by level desc,stamp desc limit 6',[now().isoformat()]):
        snap['signals']['events'].append([r['kind'],r['level'],json.loads(r['impact'])['sectors'],r['reason']])
    for t in ev.CAT:
        row=c.execute('select data from thesis where t=? order by stamp desc limit 1',[t]).fetchone()
        if row:snap['signals']['thesis'][t]=json.loads(row[0])
    if trigger:snap['trigger']=trigger


def vote_of(co):
    try:
        v=json.loads(co['voices'][3]['text'])
        return v if isinstance(v,dict) else {}
    except (KeyError,IndexError,TypeError,ValueError):return {}


def execute(c,forward,out,at,resume):
    snap=out['snap']
    ctrl=ev.read(c,'authority',OFF)
    risk=workflow.metrics(c,at)['books']['AI']
    ctrl=dict(ctrl,blocked=any(i!='回撤预警' for i in risk['issues']))
    trigger=snap.get('trigger')
    if trigger and not c.execute('select 1 from inbox where id=? and expires>?',(trigger['id'],at.isoformat())).fetchone():
        raise ValueError('事件已过期或更新')
    before={k:len(b['fills']) for k,b in forward['books'].items()}
    paper.advance(forward,out,at,resume=resume,control=ctrl)
    ev.put(c,'paper',forward)
    if snap['mode']!='live':return
    fills=[dict(x,book=k) for k,b in forward['books'].items() for x in b['fills'][before[k]:]]
    if 'bars' in snap:ev.pulse(c,at,'settle',dict(fills=fills,source=out['hash']))
    for m in ('A','HK','US'):
        rows=[r for r in snap['rows'] if r['m']==m and r['t'] in ev.CAT]
        if rows:ev.pulse(c,at,'quotes',dict(m=m,t=[r['t'] for r in rows],sessions=sorted({r['session'] for r in rows if r.get('session')})))
    eid=snap.get('trigger',{}).get('id','')
    for co in out['companies']:
        t=co['t']
        v=vote_of(co)
        valuation=snap.get('valuation',{}).get(t,{})
        o=next((o for o in forward['orders'] if o['source']==out['hash'] and o['t']==t),None)
        holding=forward['books']['AI']['positions'].get(t,{}).get('qty',0)
        prices=valuation.get('values',[])
        signed=False
        try:
            paper.signed_vote(co)
            signed=True
        except ValueError:pass
        action=v.get('action','DEFER') if signed else 'DEFER'
        research=out.get('research',{})
        record=dict(market=ev.CAT[t]['m'],scope=co.get('scope','trade' if t in FOCUS else 'observation'),signed=signed,researchAttempted=research.get('state') not in ('quotes_only','unconfigured'),
            researchState=research.get('state','complete' if signed else 'partial'),current=holding,target=holding+(o['qty'] if o else 0),
            amount=round(abs(o['qty'])*o['px'][t]*o['fx'][t],2) if o else None,order=o['id'] if o else None,
            funding='AI 模拟现金' if o and o['qty']>0 else '卖出回笼' if o else None,
            returns=[round(x/valuation['price']-1,4) if x and valuation.get('price') else None for x in prices],
            counter=co['voices'][2]['text'] if len(co['voices'])>=3 else None,thesis=co['question'],
            invalidate=v.get('invalidate',co['stop']),track=v.get('watch',co['check']),horizon=v.get('horizon'),
            risk=v.get('risk'),vote=v,voices=co['voices'],check=co['decision'],filing=co['filing'],
            valuation=valuation,snapshot=out['hash'])
        c.execute('insert or ignore into review values(?,?,?,?,?,?)',
            (digest([out['hash'],t,co['voices']]),at.isoformat(),eid,t,action,ev.encode(record)))
    return dict(complete=bool(out['companies']) and all(len(co['voices'])==5 for co in out['companies'])
        and (not eid or len(out['companies'])==len(snap['trigger']['targets'])),snapshot=out['hash'],
        note=' · '.join(co['t']+' '+co['decision'] for co in out['companies']))
