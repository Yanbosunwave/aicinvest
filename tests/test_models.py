import os
from unittest.mock import patch
import httpx
import pytest
from fastapi.testclient import TestClient
from src import credentials as cred, agents, market, app


@pytest.fixture
def local(tmp_path,monkeypatch):
    for mod in (agents,market,app):monkeypatch.setattr(mod,'HOME',tmp_path)
    monkeypatch.setattr(cred,'ENABLED',True)
    monkeypatch.setattr(cred,'RESTORE_ERROR',False)
    monkeypatch.setenv('AIC_OPENAI_PROXY','http://127.0.0.1:51081')
    for p in cred.NAMES:
        for var in (p+'_API_KEY','AIC_'+p+'_MODEL','AIC_'+p+'_MAX_CNY_PER_M'):monkeypatch.delenv(var,raising=False)
    with patch.dict(os.environ,{}):
        yield {p:dict(key='dummy-value-'+p,model='sample',rate=2) for p in cred.NAMES}


def test_proxy_required(local):
    with patch('src.credentials.openai_proxy',return_value=None),patch('httpx.Client') as mock:
        with pytest.raises(httpx.ProxyError):agents.model_client('OPENAI')
        mock.assert_not_called()
    with patch('httpx.Client') as mock:
        for p in cred.NAMES:
            agents.model_client(p)
            assert mock.call_args.kwargs['proxy']==('http://127.0.0.1:51081' if p=='OPENAI' else None)
            assert mock.call_args.kwargs['trust_env'] is False


def test_form(local):
    origin='http://127.0.0.1:8766'
    client=TestClient(app.app,base_url=origin,client=('127.0.0.1',33333))
    payload=dict(providers=local,persist=False)
    assert client.post('/api/models',json=payload).status_code==403
    client.headers.update({'x-desk':app.nonce,'origin':origin})
    assert client.post('/api/models',headers={'origin':'https://example.org'},json=payload).status_code==403
    with patch('src.setup_models.catalog',return_value=([],'HTTP 401')):
        r=client.post('/api/models',json=payload)
        assert r.status_code==409 and 'dummy-value' not in r.text
        assert not any(agents.configured(p) for p in cred.NAMES)
    with patch('src.setup_models.catalog',return_value=(['sample'],'ok')):
        assert client.post('/api/models',json=payload).json()=={'ok':True}
    assert all(agents.configured(p) for p in cred.NAMES)
    assert not cred.path().exists()
    r=client.get('/api/desk')
    assert 'dummy-value' not in r.text and len(r.json()['models'])==3
    assert client.post('/api/models',json={'forget':True}).is_success
    assert not any(agents.configured(p) for p in cred.NAMES)


@pytest.mark.skipif(os.name!='nt',reason='Windows only')
def test_windows_vault(local):
    cred.install(local,persist=True)
    assert b'dummy-value' not in cred.path().read_bytes()
    for p in cred.NAMES:os.environ.pop(p+'_API_KEY')
    cred.start()
    assert all(agents.configured(p) for p in cred.NAMES)
    cred.forget()
    assert not cred.path().exists()
