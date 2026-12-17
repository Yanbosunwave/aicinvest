"""Dated issuer data. A/H issuer results retain their original CNY basis."""
from concurrent.futures import ThreadPoolExecutor
from datetime import date
import math,requests
from .market import FOCUS,now
from .research import CASES

SEC='https://data.sec.gov/api/xbrl/companyfacts/CIK0001045810.json'
def raw(url):
    r=requests.get(url,headers={'User-Agent':'Mozilla/5.0 (compatible; AICInvest/1.0; +https://github.com/Yanbosunwave/aicinvest)'},timeout=14)
    r.raise_for_status()
    return r.json()

def sec(j,cutoff):
    if int(j['cik'])!=1045810:raise ValueError()
    units=j['facts']['us-gaap']
    choices=[]
    for key in ('Revenues','RevenueFromContractWithCustomerExcludingAssessedTax'):
        for x in units.get(key,{}).get('units',{}).get('USD',[]):
            if x.get('form') not in ('10-K','10-Q') or not x.get('start'):continue
            days=(date.fromisoformat(x['end'])-date.fromisoformat(x['start'])).days
            if not (80<=days<=100 or 350<=days<=380):continue
            if x['end']<=x['filed']<cutoff:choices.append(x)
    rev=max(choices,key=lambda x:(x['end'],x['filed'],x['start']))
    def same(key,unit):
        return next(x['val'] for x in units[key]['units'][unit]
                    if all(x.get(k)==rev[k] for k in ('start','end','accn','filed')))
    return dict(period=rev['start']+' 至 '+rev['end'],published=rev['filed'],url=SEC,
                revenue=rev['val'],income=same('NetIncomeLoss','USD'),eps=same('EarningsPerShareDiluted','USD/shares'),
                unit='美元',note='美国会计准则，摊薄每股收益。申报编号 '+rev['accn'])

def east(code,cutoff):
    url='https://datacenter-web.eastmoney.com/api/data/v1/get?reportName=RPT_LICO_FN_CPD&columns=ALL&filter=(SECURITY_CODE%3D%22'+code+'%22)&sortColumns=REPORTDATE&sortTypes=-1&pageSize=1'
    x=raw(url)['result']['data'][0]
    published=max(x['NOTICE_DATE'][:10],x['UPDATE_DATE'][:10])
    end=x['REPORTDATE'][:10]
    if x['SECURITY_CODE']!=code or not end<=published<cutoff:raise ValueError()
    return dict(period=end[:4]+'-01-01 至 '+end,published=published,url=url,
        revenue=x['TOTAL_OPERATE_INCOME'],income=x['PARENT_NETPROFIT'],eps=x['BASIC_EPS'],
        unit='人民币元',note='东方财富汇总，归母净利润及基本每股收益。'+('中芯国际 A 股 688981 合并口径，不与港元股价直接相除。' if code=='688981' else ''))

def latest(t):
    try:
        cutoff=now().date().isoformat()
        x=sec(raw(SEC),cutoff) if t=='NVDA' else east('688981' if t=='00981' else t,cutoff)
        if not all(math.isfinite(x[k]) for k in ['income','revenue','eps']) or x['revenue']<=0:raise ValueError()
        x['facts']=f"营收 {x['revenue']/1e8:,.2f} 亿{ x['unit']}，净利润 {x['income']/1e8:,.2f} 亿{x['unit']}，每股收益 {x['eps']:.2f} {x['unit']}。"
        x['calculation']=f"净利润占营收 {x['income']/x['revenue']:.2%}。"+x['note']
        return dict(x,current=True,bull='可核对下一期营收与利润率是否同步改善。',bear='需用同口径现金流和资产负债表交叉验证。')
    except (StopIteration,ValueError,KeyError,TypeError,IndexError,requests.RequestException):
        if t=='NVDA':
            return dict(CASES[t],current=False,period='2026-07-27 至 2026-10-25（本地摘录）',
                published='2026-12-09',url=SEC,
                facts='SEC 0001045810-26-000101，季度收入 115,844 百万美元，净利润 65,287 百万美元，摊薄每股收益 2.70 美元。',
                calculation='本轮未能刷新 SEC，不进入新增风险决策。',bull='留意产品结构与需求。',bear='不能用单季盈利替代长期现金流。')
        return dict(CASES[t],current=False)

def fetch():
    with ThreadPoolExecutor(3) as pool:return dict(zip(FOCUS,pool.map(latest,FOCUS)))

if __name__=='__main__':
    for t,r in fetch().items():print(t,r['published'],r['period'],r['current'])
