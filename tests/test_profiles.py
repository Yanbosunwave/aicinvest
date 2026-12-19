import json
from datetime import date
from src.market import ROOT,FOCUS
from src.quarter_feed import universe
from src.profiles import financials,query
from src.filings import summary
from src.market import TZ
from datetime import datetime

def test_coverage_including_dual_listing():
    seeds=json.loads((ROOT/'src/catalog.json').read_text(encoding='utf8'))
    assert {s['t'] for s in seeds}==set(universe())
    assert len(seeds)==147
    assert len({s['n'] for s in seeds})==146
    for s in seeds:
        assert s['m']==universe()[s['t']][0]
        assert s['question'] and s['angle']
        if s['t']=='301398':assert s['sector']=='分类待核'
        else:assert s['sector']==universe()[s['t']][2]
    assert set(FOCUS)=={'300308','00981','NVDA'}

def test_earlier_and_wrong_reports_excluded():
    sample=dict(SECURITY_CODE='000001',SECUCODE='000001.SZ',NOTICE_DATE='2026-10-26',
                UPDATE_DATE='2026-10-27',REPORTDATE='2026-09-30',TOTAL_OPERATE_INCOME=10,
                YSTZ=0,SJLTZ=None,PARENT_NETPROFIT=-1)
    assert not financials('000001','A',[sample],date(2026,10,27),{})
    assert not financials('000002','A',[sample],date(2026,10,28),{})
    x=financials('000001','A',[sample],date(2026,10,28),{})[0]
    assert x['revenueYoY']==0 and x['profitYoY'] is None and x['margin']==-10

def test_us_select_ytd_over_single_quarter():
    single=dict(SECURITY_CODE='P',SECUCODE='P.N',NOTICE_DATE='2026-11-05',REPORT_DATE='2026-09-30',
                START_DATE='2026-07-01',CURRENCY='美元',DATE_TYPE='单季报',OPERATE_INCOME=4)
    full=dict(single,START_DATE='2026-01-01',DATE_TYPE='累计季报',OPERATE_INCOME=7)
    for items in ([single,full],[full,single]):
        rows=financials('P','US',items,date(2026,12,18),{})
        assert len(rows)==1 and rows[0]['revenue']==7 and rows[0]['label']=='累计季报'
        assert rows[0]['income'] is None and rows[0]['margin'] is None

def test_hk_currency_and_missing_dates():
    row=dict(SECURITY_CODE='00700',SECUCODE='00700.HK',REPORT_DATE='2026-06-30',START_DATE='2026-01-01',
             OPERATE_INCOME=4,HOLDER_PROFIT=1,CURRENCY='HKD',OPERATE_INCOME_YOY=42)
    def parse(units):return financials('00700','HK',[row],date(2026,10,27),units)[0]
    assert parse({})['revenue'] is None
    assert parse({'2026-06-30':'美元'})['income'] is None
    result=parse({'2026-06-30':'人民币'})
    assert result['currency']=='人民币' and result['income']==1 and result['notice'] is None
    assert result['revenueYoY']==42
    assert '00700' in query('00700','HK')


def test_observation_financial_summary():
    item=dict(at='2026-12-19T10:00:00+08:00',source='https://example.org/filing',periods=[dict(
        start='2026-01-01',end='2026-09-30',label='累计季报',notice='2026-10-28',revenue=2e8,income=5e7,currency='美元')])
    result=summary('AMD',item,datetime(2026,12,19,tzinfo=TZ))
    assert result['current'] and not result['primary']
    assert result['period'].startswith('2026-01-01') and '25.00%' in result['calculation']
    assert '仅供全池观察' in result['verification']
