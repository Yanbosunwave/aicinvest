from datetime import datetime,timedelta
from src import paper,agents
from src.market import TZ,digest
from src.sessions import opening
from src.ledger import CAPITAL
from src.app import app
from fastapi.testclient import TestClient
from unittest.mock import patch
import json,pytest,httpx

CONTROL=dict(mode='enabled',epoch='fixture')
stamp=datetime(2026,12,17,20,30,tzinfo=TZ)
def evidence(at=stamp,ts=None,confirmed=True,symbol='NVDA'):
    t=symbol
    instant=ts or datetime(2026,12,16,22,30,tzinfo=TZ)
    px=dict(ts=int(instant.timestamp()),open=113,p=115,vol=5000)
    snap=dict(at=at.isoformat(),mode='live',bars={t:[px]},fx={t:[dict(ts=int(stamp.timestamp()),rate=7)]})
    voices=[dict(role=x,text='test') for x in ['行业研究员','公司分析师','反方审查员','投资委员会','独立风险审查']]
    voices[3]['text']=json.dumps(dict(ticker=t,action='BUY',sleeve='核心',reason='fixture',lots=100))
    voices[4]['text']=json.dumps(dict(ticker=t,approved=confirmed,reason='fixture'))
    snap.update(epoch='fixture',portfolio={'positions':{},'cash':CAPITAL},
        valuation={t:dict(snapshot='test',forward12={'net':1},price=115,values=[90,140,180],asOf='2026-12-16')})
    for v in voices:v.update(source='test')
    return dict(hash=digest(snap),snap=snap,companies=[dict(t=t,filing=dict(published='2026-12-14',current=True,url='https://example.org'),voices=voices,evidence='test',signatures=['test','test'])])

def planned():
    state=paper.empty()
    paper.advance(state,evidence(),stamp,control=CONTROL)
    return state,state['orders'][0]

def test_calendar():
    assert opening('NVDA',stamp).hour==22
    assert opening('NVDA',stamp.replace(month=7,day=15)).hour==21
    for symbol in ['300308','00981']:
        assert opening(symbol,stamp).isoformat()=='2026-12-18T09:30:00+08:00'

def test_deadline_and_dedup():
    s,o=planned()
    next_open=opening('NVDA',stamp)
    with pytest.raises(ValueError):paper.decide(s,o['id'],'批准',100,next_open)
    paper.advance(s,evidence(next_open+timedelta(hours=1),next_open),next_open+timedelta(hours=1),control=CONTROL)
    assert o['CIO']['status']=='未回复失效'
    assert s['books']['AI']['positions']['NVDA']['qty']==100
    assert s['books']['CIO']['nav']==CAPITAL
    assert o['AI']['price']==113
    paper.settle(s,evidence(next_open,next_open)['snap'],next_open,control=CONTROL)
    assert len(s['books']['AI']['fills'])==1

@pytest.mark.parametrize('action,qty,expected',[('拒绝',0,0),('修改',35,35),('批准',0,100)])
def test_cio(action,qty,expected):
    s,o=planned()
    with pytest.raises(ValueError):paper.decide(s,o['id'],'修改',110,stamp)
    paper.decide(s,o['id'],action,qty,stamp)
    with pytest.raises(ValueError):paper.decide(s,o['id'],action,qty,stamp)
    due=opening('NVDA',stamp)
    paper.settle(s,evidence(due,due)['snap'],due,control=CONTROL)
    assert s['books']['CIO']['positions'].get('NVDA',{}).get('qty',0)==expected

def test_no_substitution():
    s,o=planned()
    due=opening('NVDA',stamp)
    snap=evidence(due,due)['snap']
    snap['fx']={}
    paper.settle(s,snap,due,control=CONTROL)
    assert not s['books']['AI']['fills']
    paper.settle(s,snap,due+timedelta(hours=25),control=CONTROL)
    assert o['AI']['status']=='报价窗口已过'

def test_incomplete_or_stale():
    for change in ('veto','incomplete','stale','mismatch'):
        s=paper.empty()
        out=evidence(confirmed=change!='veto')
        c=out['companies'][0]
        if change=='incomplete':c['voices'].pop(1)
        if change=='stale':c['filing']['published']='2022-12-01'
        if change=='mismatch':c['voices'][3]['text']='{}'
        paper.advance(s,out,stamp,control=CONTROL)
        assert not s['orders']

@pytest.mark.parametrize('status,result',[(401,'HTTP 401'),(429,'HTTP 429'),(200,'ok')])
def test_probe_no_secrets(monkeypatch,tmp_path,status,result):
    monkeypatch.setattr(agents,'HOME',tmp_path)
    monkeypatch.setenv('AIC_OPENAI_PROXY','http://127.0.0.1:51081')
    monkeypatch.setenv('OPENAI_API_KEY','dummy-secret')
    monkeypatch.setenv('AIC_OPENAI_MODEL','sample')
    monkeypatch.setenv('AIC_OPENAI_MAX_CNY_PER_M','10')
    with patch('httpx.Client.post',return_value=httpx.Response(status,json={'choices':[{'message':{'content':'OK'},'finish_reason':'stop'}],'usage':{'total_tokens':11}})) as post:
        assert agents.probe_one('OPENAI')==result
        assert 'max_completion_tokens' in post.call_args.kwargs['json']
    assert 'dummy-secret' not in str(agents.health())
    assert agents.money()<=.001
