"""Paper execution only. Positive quantities buy, negative quantities sell."""
from .market import FOCUS, META, SECTORS
from decimal import Decimal
from math import isfinite
from datetime import date,timedelta
import copy

CAPITAL=10_000_000
LOT=dict(zip(FOCUS,(100,500,1)))
FX=dict(zip(FOCUS,(1,.91,7.2)))
START=dict(zip(FOCUS,(120,48,154)))
def initial():
    return dict(cash=CAPITAL,positions={},peak=CAPITAL,fills=[],nav=CAPITAL,drawdown=0,curve=[])

def mark(book,px,fx):
    if any(not all(isfinite(v) and v>0 for v in (px.get(t,0),fx.get(t,0))) for t in book["positions"]):
        raise ValueError('缺少有效价格或汇率')
    for t,p in book["positions"].items():
        if not all(isfinite(v) and v>0 for v in (px[t],fx[t])):raise ValueError('缺少有效价格或汇率')
        p['value']=round(p['qty']*px[t]*fx[t],2)
        p['pnl']=round(p['value']-p['basis'],2)
    book['nav']=round(book['cash']+sum(p['value'] for p in book['positions'].values()),2)
    book['peak']=max(book['peak'],book['nav'])
    book['drawdown']=round(1-book['nav']/book['peak'],6)

def simulate(book,order,px,fx,stamp):
    b=copy.deepcopy(book)
    t,q=order["t"],order["qty"]
    if t not in LOT or type(q)!=int or q==0 or q%LOT[t]:raise ValueError('交易单位不符')
    if not all(isfinite(v) and v>0 for v in (px.get(t,0),fx.get(t,0))):raise ValueError('缺价格或汇率')
    if any(f['id']==order['id'] for f in b['fills']):raise ValueError('重复成交')
    mark(b,px,fx)
    dd=b['drawdown']
    pos=b['positions'].setdefault(t,dict(qty=0,basis=0,sleeve=order["sleeve"],sector=SECTORS[META[t][2]]))
    if pos['sleeve']!=order['sleeve']:raise ValueError('仓位归属冲突')
    if pos['qty']+q<0:raise ValueError('禁止卖空')
    gross=round(q*px[t]*fx[t],2)
    # Scenario assumptions only, not exchange fee schedules
    cost=round(abs(gross)*(.0003+.0005+(.0003 if fx[t]!=1 else 0)+(.0005 if q<0 else 0)),2)
    b['cash']=round(b['cash']-gross-cost,2)
    basis=gross+cost if q>0 else q*pos['basis']/pos['qty']
    pos['basis']+=basis
    pos['qty']+=q
    if not pos['qty']: del b['positions'][t]
    mark(b,px,fx)
    if q>0:
        if max(dd,b['drawdown'])>=.2:raise ValueError('回撤触发强制复核')
        if b['cash']<.1*b['nav']:raise ValueError('现金不足 10%')
        if pos['value']>.15*b['nav']:raise ValueError('单股超过 15%')
        for key,limit in [('sector',.35),('sleeve',{'核心':.63,'卫星':.27}[pos['sleeve']])]:
            if sum(p['value'] for p in b['positions'].values() if p[key]==pos[key])>b['nav']*limit:
                raise ValueError('组合风险超限')
    b['fills'].append(dict(**order,time=stamp,price=px[t],fx=fx[t],cost=cost,realized=round(basis-gross-cost,2)))
    return b

def proposals():
    return [dict(id='case-'+t,t=t,qty=q,sleeve=s) for t,q,s in zip(FOCUS,[3000,10000,400],['卫星','核心','核心'])]

def replay(decisions):
    """Two independent books on the same synthetic price path and opening prints."""
    import math
    books={'AI':initial(),'CIO':initial()}
    for i in range(32):
        day=i+1
        px={t:round(START[t]*(1+.002*i*(1 if k!=1 else -.45)+.027*math.sin(i*.58+k)+.009*math.cos(i*2.3+k)),2) for k,t in enumerate(FOCUS)}
        for name,b in books.items():
            if day==1:
                for o in proposals():
                    d=decisions.get(o['t'],{})
                    if name=='CIO' and d.get('status') not in ['批准','修改']:continue
                    if name=='CIO':o['qty']=d['qty']
                    b=simulate(b,o,px,FX,'T+1 开盘')
                books[name]=b
            mark(b,px,FX)
            b['curve'].append(b['nav'])
    return books

def attribution(b):
    return dict(cost=round(sum(x['cost'] for x in b['fills']),2),change=round(b['nav']-CAPITAL,2),
                stress=round(-sum(p['value'] for p in b['positions'].values())*.2,2))
