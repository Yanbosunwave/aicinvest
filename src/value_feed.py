"""Read-only daily valuation inputs. Save dated, hash-verified responses outside Git."""
from concurrent.futures import ThreadPoolExecutor
import json
import time

import requests

from .market import HOME, now
from .quarter_feed import symbol, universe, atomic, store_payload, read_payload

FLOWS = """TotalRevenue OperatingIncome EBIT EBITDA NetIncomeCommonStockholders NetIncome
OperatingCashFlow FreeCashFlow CapitalExpenditure DepreciationAndAmortization
ChangeInWorkingCapital StockBasedCompensation DilutedAverageShares DilutedEPS""".split()
STOCKS = """CashAndCashEquivalents CashCashEquivalentsAndShortTermInvestments TotalDebt
MinorityInterest PreferredStock OrdinarySharesNumber StockholdersEquity TotalEquityGrossMinorityInterest
ShareIssued TreasurySharesNumber CurrentDebt LongTermDebt""".split()
FIELDS = [k+v for k in ('annual','trailing') for v in FLOWS] + [
    k+v for k in ('quarterly','annual') for v in STOCKS]
FX = ['CNY=X','HKD=X','TWD=X','EURUSD=X','JPY=X','KRW=X','ILS=X','SGD=X']


SUPPLEMENT = [p+k for p in ('annual','trailing') for k in
              ('OperatingRevenue','GrossProfit','CostOfRevenue','PretaxIncome','TaxProvision')]


def get(folder, pair):
    key, sym = pair
    dest = folder / (key+'.ref')
    if dest.exists():
        ref = json.loads(dest.read_text(encoding='utf8'))
        read_payload(folder,ref)
        return key, ref
    host = 'https://query1.finance.yahoo.com/'
    fx = sym in FX
    split = key.endswith('.actions')
    url = host + ('v8/finance/chart/' if fx or split else 'ws/fundamentals-timeseries/v1/finance/timeseries/') + sym
    params = dict(range='1y',interval='1d',events='splits') if split else dict(range='1mo',interval='1d') if fx else dict(symbol=sym,type=','.join(SUPPLEMENT if key.endswith(".sales") else FIELDS),
                    period1=1609459200,period2=int(time.time()))
    try:
        time.sleep(.55)
        r = requests.get(url,params=params,headers={'User-Agent':'Mozilla/5.0'},timeout=15)
        r.raise_for_status()
        results = r.json()['chart' if fx or split else 'timeseries']['result']
        if not results or any(x['meta']['symbol'] != (sym if fx or split else [sym]) for x in results):
            raise ValueError('symbol')
        ref = store_payload(folder,key,r.url,r.content)
        atomic(dest,ref)
        return key,ref
    except (requests.RequestException,KeyError,ValueError,TypeError) as e:
        return key,dict(error=type(e).__name__,status=getattr(getattr(e,'response',None),'status_code',None))


def fetch():
    folder = HOME/'valuation'/str(now().date())
    folder.mkdir(parents=True, exist_ok=True)
    items = [(t,symbol(t,v[0])) for t,v in universe().items()] + [(x,x) for x in FX]
    items.extend([(t+'.sales',symbol(t,v[0])) for t,v in universe().items()])
    items.extend([(t+'.actions',symbol(t,v[0])) for t,v in universe().items()])
    with ThreadPoolExecutor(3) as pool:
        refs = dict(pool.map(lambda pair:get(folder,pair),items))
    atomic(folder/'sources.json', refs)
    return folder,refs


if __name__=='__main__':
    print({t:r for t,r in fetch()[1].items() if 'error' in r})
