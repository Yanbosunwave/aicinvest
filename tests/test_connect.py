from datetime import datetime
import pytest
from src.setup_models import choose_model,catalog
from src.filings import sec
from src.schedule import current_slot
from unittest.mock import patch
import httpx

def test_selection():
    assert choose_model(['one','two'],'2')=='two'
    assert choose_model(['two'],'two')=='two'
    assert choose_model([],'custom-chat')=='custom-chat'
    for bad in ['0','-1','3','DeepSeek']:
        with pytest.raises(ValueError):choose_model(['one','two'],bad)

def test_model_names(monkeypatch):
    monkeypatch.setenv('AIC_OPENAI_PROXY','http://127.0.0.1:51081')
    items=[{'id':v} for v in ['gpt-test','embedding-model','gpt-test-2026-12-10','tts-1']]
    with patch('httpx.Client.get',return_value=httpx.Response(200,json={'data':items})):
        assert catalog('OPENAI','dummy')[0]==['gpt-test','gpt-test-2026-12-10']
    with patch('httpx.Client.get',return_value=httpx.Response(401,text='private server details')):
        assert 'private' not in catalog('OPENAI','dummy')[1]

def test_schedule():
    d=datetime(2026,12,17,7,40)
    assert current_slot(d,True)=='AI-0735'
    assert current_slot(d.replace(hour=20,minute=10),True)=='AI-2000'
    assert current_slot(d.replace(hour=20,minute=35),True) is None
    assert current_slot(d.replace(day=19)) is None
    assert current_slot(d.replace(hour=17))=='16:30'

def test_sec_point_in_time():
    fact=dict(form='10-Q',filed='2026-10-30',start='2026-07-01',end='2026-09-30',val=1,accn='id')
    def field(unit,*rows):return {'units':{unit:list(rows)}}
    base={'Revenues':field('USD',fact,dict(fact,accn='future',val=100,filed='2026-11-10')),
        'NetIncomeLoss':field('USD',fact),'EarningsPerShareDiluted':field('USD/shares',fact)}
    doc={'cik':1045810,'facts':{'us-gaap':base}}
    assert sec(doc,'2026-11-10')['revenue']==1
    with pytest.raises(ValueError):sec(doc,'2026-10-30')
    with pytest.raises(StopIteration):sec(doc,'2026-11-11')

@pytest.mark.parametrize('provider,proxy',[('OPENAI',True),('DEEPSEEK',False),('MOONSHOT',False)])
def test_provider_transport(provider,proxy):
    from src.agents import model_client
    with patch('src.credentials.openai_proxy',return_value='http://127.0.0.1:51081'), patch('httpx.Client') as client:
        for catalog_mode in [True,False]:
            model_client(provider,catalog=catalog_mode)
            options=client.call_args.kwargs
            assert options['trust_env'] is False
            assert options['proxy']==('http://127.0.0.1:51081' if proxy else None)
            assert options['follow_redirects'] is False
            assert options.get('verify',True) is True
