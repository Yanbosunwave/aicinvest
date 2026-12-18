import httpx,json
from unittest.mock import patch
import pytest
from src import agents,audit


@pytest.mark.parametrize('bad,expected',[('length',2),('401',1),('timeout',1)])
def test_attempts(tmp_path,monkeypatch,bad,expected):
    monkeypatch.setattr(agents,'HOME',tmp_path)
    for k,v in [('MOONSHOT_API_KEY','test'),('AIC_MOONSHOT_MODEL','test'),('AIC_MOONSHOT_MAX_CNY_PER_M','8')]:
        monkeypatch.setenv(k,v)
    def result(code):
        return httpx.Response(200,json={'usage':{'total_tokens':100},'choices':[{'finish_reason':code,
            'message':{'content':'2026-12-17 NVDA '+('仅观察毛利及库存变化。'*4)}}]})
    one={'length':result('length'),'401':httpx.Response(401),'timeout':httpx.ReadTimeout('timeout')}[bad]
    with patch('httpx.Client.post',side_effect=[one,result('stop')]) as post:
        for _ in range(2):
            answer=agents.checked_call('MOONSHOT','company-research',dict(stock={'t':'NVDA'},asOf='2026-12-17'),'公司分析师')
            assert bool(answer)==(expected==2)
        assert post.call_count==expected
        if expected==2:assert post.call_args_list[1].kwargs['json']['max_tokens']>8192
        monkeypatch.setenv('AIC_DAY_CNY','0')
        assert not agents.invoke('MOONSHOT','daily-briefing',{},'test')
        assert post.call_count==expected
