from datetime import datetime
import pytest
from src import valuation as v


def series():
    annual=[dict(end=f'{year}-12-31',OperatingRevenue=100,OperatingIncome=25,NetIncomeCommonStockholders=17,
                 FreeCashFlow=16,CapitalExpenditure=-9,DepreciationAndAmortization=4,ChangeInWorkingCapital=-2,
                 PretaxIncome=20,TaxProvision=4) for year in [2025,2024,2023]]
    ttm=dict(annual[0],end='2026-09-30',OperatingRevenue=120,OperatingIncome=30,NetIncomeCommonStockholders=22)
    bs=dict(end='2026-09-30',factor=1,OrdinarySharesNumber=10,CashAndCashEquivalents=35,TotalDebt=15,
            TotalEquityGrossMinorityInterest=130,StockholdersEquity=120,PreferredStock=2)
    return 'USD',ttm,annual,bs


def evaluate(data,price=1,profile='2026-09-30',t='ABC',m='US'):
    return v.analyse(dict(t=t,m=m,sector='芯片'),dict(end=price),data,
                     dict(periods=[dict(end=profile)],at='2026-12-18'),dict(USD=1,TWD=32,HKD=7.8),
                     '2026-12-18','2026-12-17')


def test_equity_bridge_reinvestment_and_margin():
    result=evaluate(series())
    b=result['base']
    assert b['bridge']==8
    assert b['nopat']==24 and b['investedCapital']==110
    assert b['roicTTM']==pytest.approx(24/110) and b['economicProfit']==13
    assert b['intensity']==pytest.approx(.6*7/120+.4*7/100)
    low,mid,high=result['scenarios']
    assert 0<low['value']<mid['value']<high['value']
    first=mid['years'][0]
    assert first['fcff']==pytest.approx(first['op']*.8-first['reinvest'])
    assert mid['value']==pytest.approx((mid['ev']+8)/10)
    assert v.opinion(result)[0]=='可考虑买入'
    required=result['requiredMargin']
    x=v.forecast(b,('solve',0,required-b['target'],0,.025))
    assert x['equity']*b['perShare']==pytest.approx(1)
    assert v.opinion(evaluate(series(),high['value']+1))[0]=='暂不买'
    with pytest.raises(ValueError):v.forecast(b,('invalid',0,0,0,.11))


@pytest.mark.parametrize('missing',['TotalDebt','StockholdersEquity','CashAndCashEquivalents','factor'])
def test_missing_inputs_never_buy(missing):
    data=series()
    del data[3][missing]
    r=evaluate(data)
    assert v.opinion(r)[0]=='资料不足'
    assert 'scenarios' not in r and r['earnings']


def test_time_and_cash_guard():
    assert v.opinion(evaluate(series(),profile='2026-12-01'))[0]=='资料不足'
    data=series()
    data[1]['FreeCashFlow']=-2
    assert v.opinion(evaluate(data))[0]=='暂不买'
    data[1]['FreeCashFlow']=None
    assert v.opinion(evaluate(data))[0]=='资料不足'
    assert v.context(datetime.fromisoformat('2000-01-01T00:00:00+08:00'))=={}


def test_split_and_fx():
    factor=v.share_adjustment([('2026-09-30',2),('2026-11-20',8),('2027-01-01',2)],'2026-09-30','2026-12-17')
    assert factor==8
    data=series()
    base=evaluate(data)['scenarios'][1]['value']
    data[3]['factor']=factor
    assert evaluate(data)['scenarios'][1]['value']==pytest.approx(base/8)
    assert evaluate(series(),m='HK')['scenarios'][1]['value']==pytest.approx(base*7.8)
    tw=('TWD',*series()[1:])
    assert evaluate(tw,t='TSM')['scenarios'][1]['value']==pytest.approx(base*5/32)


def test_nvidia_historical_cutoff():
    data=series()
    data[1]['end']='2026-10-31'
    assert v.apply_filing('NVDA',data,'2026-11-17')[3]==data[3]
    assert v.apply_filing('NVDA',data,'2026-11-18')[3]['OrdinarySharesNumber']==24186e6
