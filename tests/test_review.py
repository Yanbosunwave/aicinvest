from src.research import dcf,reverse,sensitivity,CASES
from src.market import FOCUS
from src.ledger import *
from src import agents
import pytest
def test_cases():
    assert list(CASES)==FOCUS
    assert len(sensitivity())==9
    assert dcf(1,.05,.1,.02)>dcf(1,.05,.12,.02)
    assert reverse(dcf(1,.08,.1,.025),1,.1,.025)==pytest.approx(.08)
    with pytest.raises(ValueError):dcf(1,.08,.02,.025)
def test_cio_reject():
    b=replay({t:dict(status='拒绝',qty=0) for t in FOCUS})
    assert b['CIO']['cash']==CAPITAL and b['AI']['cash']<CAPITAL
def test_sleeve_cap():
    b=initial()
    for i,o in enumerate(proposals()):
        o['sleeve']='卫星'
        o['qty']=[10000,27500,1000][i]
        if i==2:
            with pytest.raises(ValueError,match='组合风险'):simulate(b,o,START,FX,1)
        else:b=simulate(b,o,START,FX,1)
def test_independent_context(tmp_path,monkeypatch):
    from src import market
    from src import agents
    calls=[]
    def worker(provider,skill,ctx,role):
        calls.append((role,skill))
        return dict(role=role,text='fixture')
    monkeypatch.setattr(agents,'invoke',worker)
    snap=market.scan('demo')
    snap['mode']='live'
    companies=agents.research(snap)
    assert len(companies)==8 and all(len(c['voices'])==5 for c in companies)
    assert len(calls)==40
def test_evo():
    # Baseline rejected the input on a single provider failure. Regressions must not duplicate good rows.
    from src import market,history,universe
    from unittest.mock import patch
    rows=market.demo()
    for failed in [set(),{'A'},{'A','HK','US'}]:
        def batch(m):
            rs=[] if m in failed else [r.copy() for r in rows if r['m']==m]
            return rs,dict(m=m,hits=len(rs),error='fixture')
        with patch.object(market,'current_rows',side_effect=lambda rows,*_:rows),patch.object(market,'batch',batch),patch.object(history,'sample',return_value=rows),patch.object(universe,'supplementary',return_value=([],0)):
            result=market.scan('live')['rows']
            assert len(result)==len(set(r['t'] for r in result))==24
