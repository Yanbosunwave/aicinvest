import pytest,json
from datetime import datetime,timedelta
from src import agents,events as ev,monitor as m,workflow,adapters,market,mandate,audit
from src.market import TZ,FOCUS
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


def test_nvidia_ir_sec_feed(c):
    def entry(form,title,filing,host='investor.nvidia.com'):
        return f'''<item><title>NVIDIA Corporation - {form} - {title}</title>
        <link>https://{host}/financial-info/sec-filings/sec-filings-details/default.aspx?FilingId={filing}</link>
        <pubDate>Wed, 16 Dec 2026 00:00:00 -0500</pubDate></item>'''
    raw=('<rss><channel>'+entry('10-Q','Quarterly Report','19998776')+
        entry('8-K','Current report filing','19998756')+entry('NT 10-Q','Late filing','1')+
        entry('4','Ownership','2')+entry('10-K','Annual Report','3','example.org')+'</channel></rss>').encode()
    at=AT+timedelta(days=1)
    rows=adapters.sec_ir(raw,at)
    assert len(rows)==2 and rows[0]['key']=='19998776'
    assert rows[0]['stamp']=='2026-12-16T23:59:00-05:00'
    assert rows[0]['verification']=='发行人 SEC 申报索引，原文待核'
    for row in rows:ev.ingest(c,row,at)
    assert c.execute('select count(*) from inbox').fetchone()[0]==2
    assert {r[0] for r in c.execute('select kind from inbox')}=={'filing'}
    assert c.execute("select count(*) from jobs where stage='local'").fetchone()[0]==2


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


def test_tiered_universe_and_observation_response(c):
    snap=market.scan('demo')
    snap['mode']='live'
    snap['filings']={r['t']:dict(current=True) for r in snap['rows']}
    snap['valuation']={r['t']:{} for r in snap['rows']}
    snap['quarter']={r['t']:{} for r in snap['rows']}
    chosen=mandate.selected(snap)
    assert len(chosen)==8
    assert {mandate.CATALOG[t]['sector'] for t in chosen}==set(market.SECTORS)
    view=mandate.coverage(snap,[dict(t=t) for t in chosen])
    assert (view['codes'],view['companies'],view['quoted'],view['committee'])==(147,146,24,8)
    assert view['tradePool']==FOCUS and view['local']==16
    snap['trigger']=dict(targets=['MSFT'],direct=['MSFT'],indirect=[])
    assert mandate.selected(snap)==['MSFT']
    vote=dict(ticker='AMD',action='WATCH',lots=0,sleeve='卫星',reason='观察',horizon='长期',
              risk='风险',invalidate='失效',watch='现金流')
    assert audit.valid('investment-debate',json.dumps(vote),dict(stock='AMD',scope='observation'))
    assert not audit.valid('investment-debate',json.dumps(dict(vote,action='BUY',lots=1)),dict(stock='AMD',scope='observation'))
    eid=ev.ingest(c,item(title='AMD quarterly results',tickers=['AMD']),AT)
    row=ev.claim(c,'local',AT)
    assert row['id']==eid and 'AMD' in row['impact']['targets']
