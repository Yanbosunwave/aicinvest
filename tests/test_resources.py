from datetime import datetime, timedelta, timezone
from pathlib import Path
import json
from email.utils import format_datetime

import pytest

from src import resources

ROOT=Path(__file__).resolve().parents[1]/'src'
AT=datetime(2026,12,18,12,tzinfo=timezone.utc)


def read(name):
    return json.loads((ROOT/(name+'.json')).read_bytes())


def test_map_coverage_and_links():
    listed={s['t']:s for s in read('catalog')}
    graphs={g['id']:g for g in read('chains')}
    assert len(graphs)==8 and set(graphs)==set(resources.KEYWORDS)
    for sector,g in graphs.items():
        assert len(g['nodes'])==6 and len(g['stages'])==3
        assert {i for edge in g['edges'] for i in edge}==set(range(6))
        assert all(a//2+1==b//2 for a,b in g['edges'])
        names={t for n in g['nodes'] for t in n['tickers']}
        assert names<=set(listed) and '301398' not in names
        assert {t for t,x in listed.items() if x['sector']==sector}<=names
    articles=read('highlights')
    assert len({x['url'] for x in articles})==len(articles)
    assert {s for x in articles for s in x['sectors']}==set(graphs)
    for x in articles:
        assert x['url'].startswith('https://') and x['body'] and x['watch']
        assert set(x['sectors'])=={k for k,_ in x['links']}
        assert all(0<=i<len(graphs[k]['nodes']) for k,i in x['links'])
        datetime.fromisoformat(x['date'])


def rss(url='https://news.mit.edu/news/test?tracking=1',dt=AT):
    return f"""<rss><channel><item><title>Robot chips for optical interconnects</title>
    <pubDate>{format_datetime(dt)}</pubDate><link>{url}</link><description>excluded</description>
    </item></channel></rss>""".encode()


def test_feed_policy_and_retention():
    data=resources.parse(rss(),'MIT · AI',AT)
    assert len(data)==1 and data[0]['url']=='https://news.mit.edu/news/test'
    assert set(data[0]['sectors'])=={'机器人','半导体','光通信'}
    assert 'excluded' not in str(data)
    for url in ['http://news.mit.edu/test','https://news.mit.edu.fake.org/test','javascript:alert(1)']:
        assert not resources.parse(rss(url),'MIT · AI',AT)
    for n in [-91,1]:
        assert not resources.parse(rss(dt=AT+timedelta(days=n)),'MIT · AI',AT)
    assert resources.merge([data,data],AT)==data
    assert not resources.merge([data],AT+timedelta(days=91))
    with pytest.raises(ValueError):
        resources.parse(b'<!DOCTYPE xml>'+rss(),'MIT · AI',AT)


def test_refresh_resilience(monkeypatch,tmp_path):
    monkeypatch.setattr(resources,'HOME',tmp_path)
    monkeypatch.setattr(resources,'now',lambda:AT)
    monkeypatch.setattr(resources,'fetch',lambda s,t:(resources.parse(rss(),'MIT · AI',AT),dict(ok=True)))
    first=resources.refresh()
    monkeypatch.setattr(resources,'fetch',lambda s,t:([],dict(ok=False)))
    assert resources.refresh(daily=True)==first
    newer=resources.refresh()
    assert newer['items']==first['items'] and not any(x['ok'] for x in newer['status'].values())
    assert resources.latest()==newer
    (tmp_path/'resources/latest.json').write_text('{}')
    assert resources.latest() is None
