import pytest
from datetime import datetime,timedelta
from src import agents,events as ev,monitor as m,workflow
from src.market import TZ
from contextlib import closing

AT=datetime(2026,12,17,10,30,tzinfo=TZ)


@pytest.fixture
def c(tmp_path,monkeypatch):
    monkeypatch.setattr(agents,'HOME',tmp_path)
    with closing(agents.db()) as conn:
        ev.install(conn)
        yield conn


def item(**kwargs):
    return dict(dict(source='one',title='NVIDIA quarterly results',stamp=AT.isoformat(),
                     kind='news',tickers=['NVDA'],url='https://example.org'),**kwargs)


def test_merge_and_recover(c):
    eid=ev.ingest(c,item(),AT)
    assert ev.ingest(c,item(source='two',url='https://example.com'),AT)==eid
    assert ev.ingest(c,item(),AT)==eid
    assert c.execute('select count(*) from evidence').fetchone()[0]==2
    assert ev.ingest(c,item(revision='2'),AT)!=eid
    row=ev.claim(c,'local',AT)
    assert row['kind']=='filing' and row['level']==3
    assert ev.claim(c,'local',AT)
    assert not ev.claim(c,'local',AT)
    assert ev.claim(c,'local',AT+timedelta(minutes=11))['attempts']==1


def test_policy(c):
    ev.ingest(c,item(kind='policy',title='export ban',sectors=['半导体'],tickers=[]),AT)
    row=ev.claim(c,'local',AT)
    assert row['level']==4 and row['impact']['indirect'] and row['impact']['targets']
    workflow.analyze(c,row,AT,[{},{},{}])
    assert ev.claim(c,'committee',AT)['id']==row['id']
    assert not ev.claim(c,'committee',AT+timedelta(hours=1))


def test_interruption(c,monkeypatch):
    monkeypatch.setattr(m.adapters,'FEEDS',{'US':'market'})
    owner,due=m.acquire(c,AT)
    assert due==['US']
    m.complete(c,'US',owner,[],'timeout',AT)
    assert m.acquire(c,AT)[1]==[]
    t=AT+timedelta(minutes=2)
    owner,_=m.acquire(c,t)
    r=dict(t='NVDA',m='US',session='2026-12-16',change=9,stamp=AT.isoformat(),volume=2000,price=100,url='',source='test')
    m.complete(c,'US',owner,[r],None,t)
    assert c.execute('select failures from sources').fetchone()[0]==0
    assert ev.claim(c,'local',t)['kind']=='price'
    assert not list(m.adapters.alerts(c,[r],[]))
    assert c.execute('select count(*) from spend').fetchone()[0]==0
    assert m.interval('market','A',AT)==180
    assert m.interval('market','US',AT.replace(day=25,hour=23))==3600
