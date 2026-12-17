from datetime import datetime
from unittest.mock import patch
from src import agents,market
from src.market import TZ
from src import paper
from test_paper import stamp,planned,evidence

def test_replacement_and_partial_market():
    day=datetime(2026,12,17,15,0,tzinfo=TZ)
    seed={'m':'A','t':'300308','src':'daily','series':[1,2],'epoch':day.timestamp()-86400}
    later=dict(m='A',t='300308',src='quote',epoch=day.timestamp(),p=457.99)
    rows=market.combine([seed],[later])
    assert len(rows)==1 and rows[0]['p']==457.99
    assert rows[0]['series']==[1,2] and rows[0]['seriesSource']=='daily'
    coverage=[dict(m='A',hits=2)]
    clean=market.current_rows([*rows,seed],coverage,day)
    assert clean==rows and coverage[0]['excluded']==1
    assert market.current_rows([seed],[],day)==[]

def test_role_cache_bound_to_input(tmp_path,monkeypatch):
    monkeypatch.setattr(agents,'HOME',tmp_path)
    def call(provider,skill,data,role):
        return {'role':role,'text':'fixture','source':market.digest(data)}
    with patch.object(agents,'configured',return_value=True),patch.object(agents,'invoke',side_effect=call) as mock:
        a=agents.checked_call('OPENAI','risk-control',{'id':1},'risk')
        assert a==agents.checked_call('OPENAI','risk-control',{'id':1},'risk')
        assert mock.call_count==1
        agents.checked_call('OPENAI','risk-control',{'id':2},'risk')
        agents.checked_call('OPENAI','risk-control',{'id':2},'second')
        assert mock.call_count==3

def test_failed_call_not_reused(tmp_path,monkeypatch):
    monkeypatch.setattr(agents,'HOME',tmp_path)
    with patch.object(agents,'configured',return_value=True),patch.object(agents,'invoke',return_value=None) as mock:
        for _ in range(2):agents.checked_call('MOONSHOT','company-research',{},'company')
        assert mock.call_count==2

def test_rereview_does_not_remark():
    state,order=planned()
    before=len(state['books']['AI']['curve'])
    paper.advance(state,evidence(),stamp,resume=True)
    assert len(state['books']['AI']['curve'])==before and len(state['orders'])==1
