"""Fixed model transport + local response controller, no real keys."""
from datetime import timedelta
import httpx,json
from unittest.mock import patch
from test_events import c,item,AT
from test_paper import stamp,evidence
from src import agents,events as ev,market,investment,paper,bulletin,organization
from src.validation import replay
from src.sessions import opening


def test_fixed_review(c,monkeypatch):
    for provider in agents.HOST:
        monkeypatch.setenv(provider+'_API_KEY','dummy')
        monkeypatch.setenv('AIC_'+provider+'_MODEL','fixture')
        monkeypatch.setenv('AIC_'+provider+'_MAX_CNY_PER_M','1')
    ctrl=investment.switch(c,'enabled',stamp)
    state=paper.empty()
    snap=evidence()['snap']
    snap.update(rows=[dict(t='NVDA',s='AI算力',m='US',p=115,ch=1,session='2026-12-16')],
        filings={'NVDA':dict(current=True,published='2026-12-16',url='https://example.org')},
        valuation={'NVDA':dict(values=[90,145,190],price=115,forward12={'net':1},asOf='2026-12-16',snapshot='fixture')})
    eid=ev.ingest(c,item(stamp=stamp.isoformat(),kind='price',title='NVDA price',change=6,held=True),stamp)
    investment.attach(c,snap,dict(id=eid,kind='price',targets=['NVDA'],level=3,verified=True,
        expires=(stamp+timedelta(minutes=20)).isoformat(),facts=[dict(price=115,session='2026-12-16')]))
    def reply(*args,**kwargs):
        prompt=kwargs['json']['messages'][0]['content']
        text='2026-12-17 NVDA 估值仅为研究假设，需持续核对现金转化、收入、费用及客户集中度。'
        if '投资委员会' in prompt:text=json.dumps(dict(ticker='NVDA',action='BUY',lots=100,sleeve='核心',
            reason='fixture',risk='test',invalidate='test',horizon='test',watch='test'))
        if '独立风险审查' in prompt:text=json.dumps(dict(ticker='NVDA',approved=True,reason='fixture'))
        return httpx.Response(200,json={'usage':{'total_tokens':100},'choices':[dict(finish_reason='stop',message={'content':text})]})
    with patch('httpx.Client.post',side_effect=reply) as post:
        out=dict(snap=snap,hash=market.digest(snap),companies=agents.research(snap))
        assert agents.research(snap)==out['companies']
        assert post.call_count==5
    assert investment.execute(c,state,out,stamp,False)['complete']
    assert len(state['orders'])==1
    assert c.execute('select count(*) from calls where event=?',[eid]).fetchone()[0]==5
    assert organization.view(c,stamp,event=eid)['orders']
    due=opening('NVDA',stamp)
    paper.settle(state,evidence(due,due)['snap'],due,ctrl)
    assert len(state['books']['AI']['fills'])==1
    assert not state['books']['CIO']['fills']
    result=organization.view(c,stamp+timedelta(minutes=1))
    assert len(result['departments'])==8
    assert sum(len(s['posts']) for s in result['departments'])==25
    monkeypatch.setenv('AIC_EVENT_CNY','0')
    snap['at']=(stamp+timedelta(minutes=1)).isoformat()
    with patch('httpx.Client.post') as post:
        assert not agents.research(snap)[0]['voices']
        assert not post.called


def test_holdout():
    s={'NVDA':[(str(i).zfill(2),i+10) for i in range(60)],'US':[(str(i).zfill(2),20) for i in range(60)]}
    a=replay(s)['NVDA']
    s['NVDA'][-1]=('59',1)
    b=replay(s)['NVDA']
    assert a['train']==b['train'] and a['test']!=b['test']
