from src import app as api
from src import agents,market
from src.ledger import *
from contextlib import closing
from unittest.mock import patch
import pytest
from fastapi.testclient import TestClient

@pytest.fixture(autouse=True)
def isolated(tmp_path,monkeypatch):
    for mod in [api,market,agents]:monkeypatch.setattr(mod,'HOME',tmp_path)
    for key in agents.HOST:monkeypatch.delenv(key+'_API_KEY',raising=False)

def test_books():
    a=replay({})
    assert a['CIO']['nav']==CAPITAL and a['AI']['cash']<CAPITAL
    b=replay({o['t']:{'status':'批准','qty':o['qty']} for o in proposals()})
    assert b['AI']==b['CIO']
    assert sum(p['pnl'] for p in b['AI']['positions'].values())==pytest.approx(attribution(b['AI'])['change'],abs=.02)

@pytest.mark.parametrize('qty,reason',[(1,'交易单位'),(-100,'卖空'),(15000,'单股'),(80000,'现金')])
def test_risk(qty,reason):
    with pytest.raises(ValueError,match=reason):
        simulate(initial(),dict(proposals()[0],qty=qty),START,FX,1)

def test_price_and_fx():
    with pytest.raises(ValueError):simulate(initial(),proposals()[1],START,{},1)
    with pytest.raises(ValueError):simulate(initial(),proposals()[1],{},FX,1)

def test_liquidate_and_duplicate():
    o=proposals()[0]
    b=simulate(initial(),o,START,FX,1)
    with pytest.raises(ValueError):simulate(b,o,START,FX,1)
    b=simulate(b,dict(o,id='close',qty=-o['qty']),START,FX,2)
    assert not b['positions'] and b['nav']==CAPITAL-sum(f['cost'] for f in b['fills'])

def test_drawdown():
    with pytest.raises(ValueError,match='回撤'): simulate(dict(initial(),peak=15e6),proposals()[0],START,FX,1)
def test_ui_approval():
    client=TestClient(api.app)
    d=client.get('/api/desk?mode=demo').json()
    assert len(d['data']['snap']['rows'])==24
    path='/api/demo/approve'
    assert client.post(path).status_code==403
    client.headers['x-desk']=d['nonce']
    for t,action in zip(FOCUS,['修改','拒绝','未回复']):
        args=dict(t=t,status=action,qty=100)
        assert client.post(path,json=args).is_success
        assert client.post(path,json=args).status_code==409
    assert client.post('/api/ask',json={'q':'风险','mode':'demo'}).is_success
    assert client.get('/api/desk').json()['data'] is None

def test_recovery(monkeypatch):
    monkeypatch.setattr(api,'configured',lambda provider:True)
    def sample(mode):return market.scan('demo')
    monkeypatch.setattr(api,'scan',sample)
    original=api.summarize
    def broken(s):raise RuntimeError()
    monkeypatch.setattr(api,'summarize',broken)
    with pytest.raises(RuntimeError):api.run('live','test')
    monkeypatch.setattr(api,'scan',broken)
    monkeypatch.setattr(api,'summarize',original)
    api.run('live','test')
    api.run('live','test')
    events=api.desk()['events']
    assert sum(e['action']=='完成' for e in events)==1
    assert any(e['action']=='恢复' for e in events)

@pytest.mark.parametrize('refresh_only,state',[(True,'quotes_only'),(False,'unconfigured')])
def test_refresh_without_models_has_no_decision(monkeypatch,refresh_only,state):
    monkeypatch.setattr(api,'scan',lambda mode:market.scan('demo'))
    with closing(api.db()) as c:
        api.ev.install(c)
        api.put(c,'last_review',dict(at='2026-12-18T17:37:09+08:00',hash='previous',companies=[dict(t='NVDA',voices=[dict(role='行业研究员')])]))
    with patch.object(api,'research') as model:
        api.run('live','06:30' if refresh_only else 'manual',refresh_only=refresh_only)
        assert not model.called
    with closing(api.db()) as c:
        assert c.execute('select count(*) from review').fetchone()[0]==0
        assert api.ev.read(c,'live')['research']['state']==state
    view=api.desk()['data']
    assert view['research']['previousHash']=='previous'
    assert view['companies'][0]['t']=='NVDA'


def test_public_refresh_settles_existing_order(monkeypatch):
    from test_paper import evidence,stamp
    from src import investment,paper
    from src.sessions import opening
    due=opening('NVDA',stamp)
    with closing(api.db()) as c:
        api.ev.install(c)
        control=investment.switch(c,'enabled',stamp)
        state=paper.empty()
        initial=evidence()
        initial['snap']['epoch']=control['epoch']
        initial['hash']=market.digest(initial['snap'])
        paper.advance(state,initial,stamp,control=control)
        api.put(c,'paper',state)
    later=evidence(due,due)
    later['snap']['rows']=[dict(t='NVDA',n='英伟达',m='US',s='AI算力',p=115,ch=0,relative=0,src='fixture',session='2026-12-17',series=[])]
    monkeypatch.setattr(api,'scan',lambda mode:later['snap'])
    monkeypatch.setattr(api,'enrich',lambda snap:None)
    monkeypatch.setattr(api,'now',lambda:due)
    with patch('src.quarter.context',return_value=None),patch('src.valuation.context',return_value=None),patch.object(api,'research') as model:
        api.run('live','06:30',refresh_only=True)
        assert not model.called
    with closing(api.db()) as c:
        state=api.ev.read(c,'paper')
        assert len(state['books']['AI']['fills'])==1
        assert c.execute('select count(*) from review').fetchone()[0]==0
        assert api.ev.read(c,'live')['research']['state']=='quotes_only'


def test_budget(monkeypatch):
    for name,value in [('OPENAI_API_KEY','test'),('AIC_OPENAI_MODEL','mock'),('AIC_OPENAI_MAX_CNY_PER_M','500000')]:
        monkeypatch.setenv(name,value)
    assert agents.invoke('OPENAI','valuation',{},'test') is None
    assert agents.money()==0
def test_evidence():
    s=market.scan('demo')
    assert len(set(r['s'] for r in s['rows']))==8
    assert len(agents.research(s))==3
    assert market.digest(s)!=market.digest(dict(s,at='new'))


def test_desk_accepts_observation_company():
    snap=market.scan('demo')
    companies=[dict(t='AMD',scope='observation',voices=[],filing=dict(current=False,period='测试汇总'))]
    out=dict(snap=snap,companies=companies,observation=api.mandate.coverage(snap,companies),
             research=dict(state='partial'),hash='fixture')
    with closing(api.db()) as c:
        api.ev.install(c)
        api.put(c,'live',out)
    view=api.desk()
    assert view['data']['companies'][0]['filing']['period']=='测试汇总'
    assert view['names']['AMD']=='超微半导体'
