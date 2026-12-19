from datetime import timedelta
from contextlib import closing
from src import investment as inv,bulletin,events as ev,market,agents,paper,organization
from src.sessions import opening
from test_paper import stamp,evidence
import json,pytest,copy


@pytest.fixture
def c(tmp_path,monkeypatch):
    for m in (market,agents):monkeypatch.setattr(m,'HOME',tmp_path)
    with closing(agents.db()) as conn:
        ev.install(conn)
        yield conn


def packet(state,ctrl,action='BUY',lots=100):
    out=evidence()
    snap=out['snap']
    snap.update(rows=[],portfolio=copy.deepcopy(state['books']['AI']),epoch=ctrl['epoch'],
        valuation={'NVDA':dict(values=[90,140,180],price=115,forward12={'net':1},asOf='2026-12-16',snapshot='fixture')})
    co=out['companies'][0]
    co.update(question='hypothesis',stop='margin',check='profit',evidence='e',signatures=['e','e'],decision='pending')
    co['filing'].update(current=True,url='https://example.com')
    for v in co['voices']:v.update(source='e')
    vote=co['voices'][3]
    vote['text']=json.dumps(dict(json.loads(vote['text']),action=action,lots=lots))
    out['hash']=market.digest(snap)
    return out


@pytest.mark.parametrize('action,lots,left',[('BUY',100,100),('SELL',100,0),('REDUCE',40,60),('ADD',10,110)])
def test_authority(c,action,lots,left):
    ctrl=inv.switch(c,'enabled',stamp)
    state=paper.empty()
    if action!='BUY':
        b=state['books']['AI']
        b['positions']['NVDA']=dict(qty=100,value=80500,basis=80500,sleeve='核心',sector='AI算力')
        b['cash']-=80500
    out=packet(state,ctrl,action,lots)
    paper.advance(state,out,stamp,control=ctrl)
    paper.advance(state,out,stamp,resume=True,control=ctrl)
    assert len(state['orders'])==1
    due=opening('NVDA',stamp)
    paper.settle(state,evidence(due,due)['snap'],due,ctrl)
    assert state['books']['AI']['positions'].get('NVDA',{}).get('qty',0)==left
    assert not state['books']['CIO']['fills']


def test_pause(c):
    ctrl=inv.switch(c,'enabled',stamp)
    state=paper.empty()
    out=packet(state,ctrl)
    inv.execute(c,state,out,stamp,False)
    assert state['orders'][0]['AI']['status']=='待开盘'
    inv.switch(c,'paused',stamp)
    ctrl=inv.switch(c,'enabled',stamp)
    state=ev.read(c,'paper')
    due=opening('NVDA',stamp)
    paper.settle(state,evidence(due,due)['snap'],due,ctrl)
    assert not state['books']['AI']['fills']
    legacy=paper.empty()
    paper.advance(legacy,evidence(),stamp,control=dict(mode='enabled',epoch='fixture'))
    assert legacy['orders'][0]['AI']['status']=='待开盘'
    legacy['orders'][0].pop('epoch')
    paper.settle(legacy,evidence(due,due)['snap'],due,ctrl)
    assert not legacy['books']['AI']['fills']


@pytest.mark.parametrize('why',['veto','missing','bad','risk','limit','DEFER','WATCH','AVOID','HOLD'])
def test_no_trade(c,why):
    ctrl=inv.switch(c,'enabled',stamp)
    state=paper.empty()
    out=packet(state,ctrl,why if why.isupper() else 'BUY',10000 if why=='limit' else 100)
    if why=='missing':out['snap']['valuation']={}
    if why=='veto':out['companies'][0]['voices'][4]['text']='{}'
    if why=='bad':out['companies'][0]['voices'][0]['source']='bad'
    if why=='risk':ctrl['blocked']=True
    out['hash']=market.digest(out['snap'])
    paper.advance(state,out,stamp,control=ctrl)
    assert not state['orders']


def test_daily(c,tmp_path):
    ev.pulse(c,stamp-timedelta(hours=1),'quotes',dict(m='US',t=['NVDA'],sessions=['2026-12-16']))
    ev.pulse(c,stamp-timedelta(minutes=1),'failure',dict(source='SEC'))
    bulletin.close_day(c,stamp,True)
    bulletin.close_day(c,stamp+timedelta(minutes=5),True)
    ev.pulse(c,stamp,'risk',dict(issues={'AI':[]}))
    bulletin.close_day(c,stamp+timedelta(days=2),True)
    rows=list(c.execute('select * from daily order by day'))
    assert len(rows)==3 and len(list((tmp_path/'briefs').glob('*.md')))==3
    assert all(40<=len(r['body'])<=60 for r in rows)
    assert '异常' in rows[0]['body'] and '1只' in rows[0]['body']
    assert json.loads(rows[1]['detail'])['late'] and json.loads(rows[1]['detail'])['riskChecks']==1
    assert '缺报' in rows[-1]['body']

def test_empty_refresh_is_not_a_decision(c):
    record=dict(signed=False,voices=[],check='审议未齐，禁止生成模拟指令')
    c.execute('insert into review values(?,?,?,?,?,?)',
        ('legacy',stamp.isoformat(),'','NVDA','DEFER',ev.encode(record)))
    body,detail=bulletin.build(c,(stamp-timedelta(hours=1)).isoformat(),(stamp+timedelta(hours=1)).isoformat())
    view=organization.view(c,stamp)
    assert '未发起模型审议' in body
    assert detail['researchRecords']==0 and detail['skippedEmptyRefreshes']==1
    assert view['reviewCount']==0 and view['researchCount']==0
    assert view['reviews'][0]['state']=='未配置模型'


@pytest.mark.parametrize('action,state',[('DEFER','证据不足'),('WATCH','投委会主动不交易'),('HOLD','投委会主动不交易')])
def test_signed_no_trade_states(action,state):
    row=dict(action=action,record=dict(signed=True,voices=[{}]*5,order=None))
    assert organization.review_state(row)==state


def test_no_implicit_authority():
    s=paper.empty()
    paper.advance(s,evidence(),stamp)
    assert s['orders'][0]['AI']['status']=='未授权失效'
    assert s['orders'][0]['CIO']['status']=='待审批'
