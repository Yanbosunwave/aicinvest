from datetime import datetime
import pytest
from src import quarter as q, quarter_feed as feed, cash_review as cr
from src.market import TZ, digest, FOCUS, SECTORS

def stamp(h):
    return datetime(2026,12,18,h,30,tzinfo=TZ)

def test_intersection_ignores_incomplete_us_bar():
    assert q.window(stamp(1))==('2026-09-16','2026-12-16')
    assert q.window(stamp(6))==('2026-09-17','2026-12-17')
    assert q.window(datetime(2026,10,5,18,tzinfo=TZ))[1]=='2026-09-30'

def test_session_count_and_symbols():
    assert len(feed.universe())==147
    assert feed.instruments()['00981']=='0981.HK'
    assert 'ABB' not in feed.universe() and 'PSTG' not in feed.universe()
    assert feed.universe()['688981'][2]==feed.universe()['00981'][2]
    assert feed.universe()['09660'][2]=='AI算力'

def test_return_drawdown_and_last20():
    x=q.stats([100,125,75]+[110]*19)
    assert x['ret']==pytest.approx(10)
    assert x['dd']==pytest.approx(-40)
    assert x['recent']==pytest.approx(-12)
    with pytest.raises(ValueError):q.stats([100]*20+[0])
    with pytest.raises(ValueError):q.stats([100]*20+[float('nan')])

def test_ohlc_crosscheck(monkeypatch):
    market='HK'
    d='2026-10-05'
    bar={'open':[5.010000229],'high':[5.0],'low':[4.87],'close':[4.905],'volume':[300]}
    meta=dict(symbol='1478.HK',currency='HKD')
    data=dict(meta=meta,timestamp=[datetime.fromisoformat(d+'T09:30+08:00').timestamp()],
              indicators=dict(quote=[bar],adjclose=[dict(adjclose=[4.8])]))
    monkeypatch.setattr(q,'read_payload',lambda *_:dict(chart=dict(result=[data])))
    args=(None,{'retrieved':stamp(1).isoformat()},'01478',market,stamp(6))
    assert not q.as_bars(*args)
    assert not q.as_bars(*args,checks={d:[5.01,5.01,4.87,4.8]})
    assert q.as_bars(*args,checks={d:[5.01,5.01,4.87,4.905]})[d][1]==5.01
    meta['currency']='USD'
    with pytest.raises(ValueError):q.as_bars(*args)

def test_integrity(tmp_path,monkeypatch):
    monkeypatch.setattr(q,'HOME',tmp_path)
    folder=tmp_path/'quarter'
    folder.mkdir()
    ref=feed.store_payload(folder,'A','test',b'{}')
    assert feed.read_payload(folder,ref)=={}
    (folder/(ref['sha256']+'.json')).write_bytes(b'[]')
    with pytest.raises(ValueError):feed.read_payload(folder,ref)
    p={'end':'2026-12-16'}
    feed.atomic(folder/'latest.json',dict(p,id=digest(p)))
    assert q.latest()['end']=='2026-12-16'
    feed.atomic(folder/'latest.json',dict(end='2026-12-17',id=digest(p)))
    assert q.latest() is None

def test_report_dates_and_units():
    assert cr.metrics('300308')['fcf']==pytest.approx(-11.5243137)
    assert cr.metrics('00981')['ttm']==pytest.approx(-104.74076,abs=.001)
    assert cr.metrics('NVDA')['fcf']==pytest.approx(1136.72)
    assert cr.metrics('NVDA')['ttm']==pytest.approx(1485.72)
    p=dict(rows=[dict(t='NVDA',end=123.28)],end='2026-11-17')
    assert 'NVDA' not in cr.review(p)
    p['end']='2026-12-16'
    x=cr.review(p)['NVDA']
    assert x['implied'][1]['growth']==pytest.approx(10.54,abs=.01)
    p['end']='2027-04-01'
    assert cr.review(p)=={}

def test_stale_context(monkeypatch):
    panel=dict(at=stamp(1).isoformat(),end='2026-12-16',rows=[dict(t='NVDA')])
    monkeypatch.setattr(q,'latest',lambda:panel)
    assert not q.context(stamp(0))
    assert not q.context(stamp(6))

def test_coverage_guard():
    panel=dict(markets={m:dict(count=20,total=20) for m in feed.MARKETS},sectors=SECTORS,rows=[dict(t=t) for t in FOCUS])
    assert q.eligible(panel)
    panel['markets']['HK']['count']=17
    assert not q.eligible(panel)

def test_daily_idempotence_and_failure(monkeypatch,tmp_path):
    monkeypatch.setattr(q,'HOME',tmp_path)
    monkeypatch.setattr(q,'now',lambda:stamp(7))
    calls=[]
    def fail(*args,**kwargs):
        calls.append(1)
        raise ValueError()
    monkeypatch.setattr(q,'publish',fail)
    q.daily()
    q.daily()
    assert calls==[1]
    monkeypatch.setattr(q,'now',lambda:stamp(9))
    monkeypatch.setattr(q,'latest',lambda:dict(end='2026-12-17'))
    q.daily()
    assert calls==[1]

def test_local_question_isolates_short_tickers():
    rows=[dict(t=t,n=t,ret=1,dd=-2,excess=2,sector='存储') for t in ['P','APP']]
    p=dict(id='example',start='2026-09-16',end='2026-12-16',rows=rows,cash={},sectors={})
    text=q.answer('APP三个月',p)
    assert 'APP' in text and chr(10)+'P　' not in text

def test_failed_daily_retry_bounded(monkeypatch,tmp_path):
    monkeypatch.setattr(q,'HOME',tmp_path)
    runs=[]
    def failed(at,refresh):
        runs.append(refresh)
        raise OSError()
    monkeypatch.setattr(q,'publish',failed)
    for h in (7,9,11):
        monkeypatch.setattr(q,'now',lambda:stamp(h))
        q.daily()
    assert runs==[False,True]
