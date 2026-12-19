"""Read-only, five-year FCFF screening. No execution or approval authority."""
import csv
import json
from datetime import date, datetime
from math import isfinite
from statistics import median
from zoneinfo import ZoneInfo

from .market import HOME, ROOT, now, digest
from .quarter_feed import MARKETS, atomic, read_payload, symbol
from .value_feed import FX, fetch

LABELS = ['可考虑买入', '等待', '暂不买', '资料不足']
SCENARIOS = [('谨慎', -.05, -.025, .02, .015),
             ('基准', 0., 0., 0., .025),
             ('乐观', .05, .025, -.015, .03)]


def clip(x, low, high):
    return min(high, max(low, x))


def days(a, b):
    return (date.fromisoformat(a) - date.fromisoformat(b)).days


def inputs(folder, refs, ticker, market, cutoff):
    series = {}
    for key in [ticker, ticker+'.sales']:
        data = read_payload(folder, refs[key])
        for row in data['timeseries']['result']:
            if row['meta']['symbol'] != [symbol(ticker, market)]:
                raise ValueError('证券映射不符')
            field = row['meta']['type'][0]
            kind = next(p for p in ('annual','trailing','quarterly') if field.startswith(p))
            for x in row.get(field, []):
                if not x or not x['asOfDate'] < cutoff:
                    continue
                if x['periodType'] != {'annual':'12M','quarterly':'3M','trailing':'TTM'}[kind]:
                    continue
                value = x['reportedValue']['raw']
                if isinstance(value, (int,float)) and isfinite(value):
                    code = x['currencyCode']
                    bucket = series.setdefault((kind,x['asOfDate']),{})
                    bucket[field[len(kind):]] = (value,code)
    keys = sorted(series,reverse=True)
    trailing = next(k for k in keys if k[0]=='trailing' and 'OperatingRevenue' in series[k])
    currency = series[trailing]['OperatingRevenue'][1]
    def same(key):
        return {k:v for k,(v,c) in series[key].items() if c==currency}
    def income(x):
        if 'OperatingRevenue' not in x and 'GrossProfit' in x and 'CostOfRevenue' in x:
            x['OperatingRevenue'] = x['GrossProfit'] + x['CostOfRevenue']
        return all(k in x for k in ('OperatingRevenue','OperatingIncome','NetIncomeCommonStockholders')) and x['OperatingRevenue']>0
    annual = []
    for k in keys:
        if k[0]=='annual' and k[1]<=trailing[1]:
            row = same(k)
            if income(row):
                annual.append(dict(row,end=k[1]))
    latest = same(trailing)
    bs = next(k for k in keys if k[0]=='quarterly' and k[1]<=trailing[1] and 'OrdinarySharesNumber' in series[k])
    if not income(latest) or len(annual)<2:
        raise ValueError('缺同币种营业收入或两期年度损益')
    return currency, dict(latest,end=trailing[1]), annual, dict(same(bs),end=bs[1])


def forex(folder, refs, end):
    rates = {'USD':1.0}
    for sym in FX:
        try:
            r = read_payload(folder,refs[sym])['chart']['result'][0]
            if r['meta']['symbol'] != sym:
                continue
            tz = ZoneInfo(r['meta']['exchangeTimezoneName'])
            for stamp,v in zip(r['timestamp'],r['indicators']['quote'][0]['close']):
                if str(datetime.fromtimestamp(stamp,tz).date())==end and v and v>0 and isfinite(v):
                    rates[sym[:3]]=1/v if sym=='EURUSD=X' else v
        except (KeyError,ValueError,TypeError,IndexError,OSError):
            continue
    return rates


def reinvest(row):
    # Yahoo uses cash signs: purchases negative, a working capital build negative.
    try:
        capex = -row['CapitalExpenditure']
        depreciation = row['DepreciationAndAmortization']
        if capex>=0 and depreciation>=0:
            return (capex-depreciation-row['ChangeInWorkingCapital'])/row['OperatingRevenue']
    except KeyError:
        pass
    return None


def drivers(x, history):
    rev = x['OperatingRevenue']
    margin = x['OperatingIncome']/rev
    net = x['NetIncomeCommonStockholders']/rev
    annual = history[:3]
    historical = median(a['OperatingIncome']/a['OperatingRevenue'] for a in annual)
    net_hist = median(a['NetIncomeCommonStockholders']/a['OperatingRevenue'] for a in annual)
    first,last = history[-1],history[0]
    span = days(last['end'], first['end'])/365.25
    if span < .8:
        raise ValueError('收入历史过短')
    long = (last['OperatingRevenue']/first['OperatingRevenue'])**(1/span)-1
    prior = min(history,key=lambda a:abs(days(x['end'],a['end'])-365))
    gap = days(x['end'],prior['end'])/365.25
    recent = (rev/prior['OperatingRevenue'])**(1/gap)-1 if .65<=gap<=1.6 else long
    growth = clip(.45*clip(recent,-.25,.45)+.35*clip(long,-.25,.45)+.2*.03,-.10,.22)
    ratio = [v for a in annual if (v:=reinvest(a)) is not None]
    current = reinvest(x)
    tax_rates = [a['TaxProvision']/a['PretaxIncome'] for a in annual
                 if a.get('PretaxIncome',0)>0 and 'TaxProvision' in a]
    tax = clip(median(tax_rates),.15,.3) if tax_rates else .20
    base = dict(sales=rev,op=margin,net=net,growth=growth,long=long,recent=recent,
                target=.6*margin+.4*historical,netTarget=min(.6*net+.4*net_hist,(.6*margin+.4*historical)*(1-tax)),
                tax=tax,taxDefault=not tax_rates,fcf=x.get('FreeCashFlow'),
                cfo=x.get('OperatingCashFlow'),capex=x.get('CapitalExpenditure'),
                opHist=historical,profit=x['NetIncomeCommonStockholders'],
                profitable=sum(a['FreeCashFlow']>0 for a in annual if 'FreeCashFlow' in a),
                history=len(annual),annualFCF=[{'end':a['end'],'fcf':a.get('FreeCashFlow')} for a in annual],
                reinvestTTM=current,reinvestHistory=median(ratio) if ratio else None)
    if ratio:
        base['intensity']=max(0,median(ratio) if current is None else .6*current+.4*median(ratio))
    return base


def forecast(b, scenario):
    name,dg,dm,dr,terminal = scenario
    rate = b['wacc']+dr
    if not (0 < terminal < rate < 1 and b['roic'] > terminal):
        raise ValueError('终值参数无效')
    sales = b['sales']
    growth = b['growth']+dg
    path = []
    pv = 0
    for year in range(1,6):
        fade = max(0,year-2)/4
        g = growth*(1-fade)+terminal*fade
        delta = sales*g
        sales += delta
        m = b['target']+dm
        op = sales*m
        nopat = op*(1-b['tax'])
        net = sales*(b['netTarget']+dm*(1-b['tax']))
        capital = max(max(0,delta)/b['turnover'],sales*b['intensity']*(1-year/6))
        fcf = nopat-capital
        pv += fcf/(1+rate)**year
        path.append(dict(sales=sales,op=op,net=net,eps=net*b['perShare'],fcff=fcf,
                         reinvest=capital,nopat=nopat,growth=g))
    terminal_flow = nopat*(1+terminal)*(1-terminal/b['roic'])
    tv = terminal_flow/(rate-terminal)/(1+rate)**5
    ev = pv+tv
    equity = ev+b['bridge']
    return dict(name=name,rate=rate,g=terminal,growth=growth,margin=m,years=path,
                terminalFlow=terminal_flow,tv=tv,pv=pv,ev=ev,equity=equity,
                value=equity*b['perShare'] if equity>0 and nopat>0 and ev>0 else None)


def opinion(row):
    b, price = row['base'], row['price']
    if row['blocks']:
        return LABELS[3], '待核', '；'.join(row['blocks'])
    low,mid,high = [s['value'] for s in row['scenarios']]
    if mid is None:
        return LABELS[2], '不适用', '基准经营价值或持续利润非正，暂不按永续模型定价。'
    if not high or high<mid or (low and low>mid):
        return LABELS[3], '待核', '情景价值次序异常，需复核增量资本回报。'
    mos = 1-price/mid
    row['mos']=mos
    row['threshold']=mid*.75
    tag = '偏高' if price>high or price>mid*1.15 else '偏低' if mos>=.25 else '区间内'
    if price>high:
        return LABELS[2],tag,'价格超过乐观情景，需验证增长或利润率能否突破假设。'
    if b['fcf']<=0 or b['profit']<=0 or b['op']<=0:
        return LABELS[2],tag,'近十二个月自由现金流或利润非正，先核实扩产回报与扭亏条件。'
    if tag=='偏高':
        return LABELS[2],tag,'高于基准价值 15% 以上，暂不追价。'
    reasons=[]
    if mos<.25:reasons.append('基准折价不足 25%')
    if not low or price>low:reasons.append('谨慎情景未覆盖股价')
    if b['profitable']<3:reasons.append('未连续三个财年产生正自由现金流')
    if b['growth']<=0:reasons.append('收入增长假设非正')
    if row['scenarios'][1]['years'][0]['fcff']<=0:reasons.append('首年预测企业自由现金流非正')
    if b['fcf']/b['profit']<.6:reasons.append('现金转化不足 60%')
    if row.get('cautions'):reasons.extend(row['cautions'])
    if reasons:return LABELS[1],tag,'；'.join(reasons)
    return LABELS[0],tag,'谨慎情景仍覆盖股价，基准折价至少 25%，过去三年及滚动期自由现金流均为正。'

def analyse(seed, quote, data, profile, rates, cutoff, end):
    t, m = seed['t'],seed['m']
    unit,x,history,bs = data
    currency = MARKETS[m][2]
    blocks,cautions = [],[]
    b = drivers(x,history)
    row = dict(seed,unit=unit,currency=currency,period=x['end'],balance=bs['end'],
               price=quote.get('end'),base=b,blocks=blocks,cautions=cautions)
    if not bs.get('factor'):blocks.append('拆股或收盘价复核未通过')
    if not row['price'] or not isfinite(row['price']) or row['price']<=0 or seed['sector']=='分类待核':
        blocks.append('缺可比收盘价或分类待核')
    if not 0<days(cutoff,end)<=5:blocks.append('行情日期待更新')
    if days(cutoff,x['end'])>190 or days(cutoff,bs['end'])>210:blocks.append('财务数据过期')
    if days(x['end'],bs['end'])>105:blocks.append('资产负债表滞后')
    elif abs(days(x['end'],bs['end']))>10:cautions.append('股本或负债数据滞后')
    recent = (profile.get('periods') or [{}])[0]
    if not recent.get('end') or not 0<=days(cutoff,profile['at'][:10])<=5:
        blocks.append('缺近期档案核对')
    elif days(recent['end'],x['end'])>20:
        blocks.append('已有更新一期财报，待重算现金流')
    if b['fcf'] is None:blocks.append('缺滚动自由现金流')
    if not 0<=days(x['end'],history[0]['end'])<=460:blocks.append('年报历史不连续')
    if b['reinvestTTM'] is None:cautions.append('净再投资仅用历史年报')
    if b['reinvestHistory'] is None:blocks.append('缺资本支出、折旧或营运资金变动')
    if b['cfo'] is not None and b['capex'] is not None and b['fcf'] is not None:
        if abs(b['cfo']+b['capex']-b['fcf'])>.005*b['sales']:blocks.append('现金流勾稽异常')
    if not all(c in rates for c in (unit,currency)):blocks.append('缺同日汇率')
    missing = [label for k,label in [('TotalDebt','总债务'),('CashAndCashEquivalents','现金'),
               ('TotalEquityGrossMinorityInterest','合并权益'),('StockholdersEquity','股东权益')]
               if k not in bs]
    if missing:blocks.append('缺'+'、'.join(missing))
    # Even when valuation is blocked, retain the independent operating forecast.
    row['earnings']=[dict(sales=b['sales']*(1+b['growth'])**i,
                          net=b['sales']*(1+b['growth'])**i*b['netTarget']) for i in (1,2)]
    if blocks:return row
    cash = bs.get('CashCashEquivalentsAndShortTermInvestments',bs['CashAndCashEquivalents'])
    if cash < bs['CashAndCashEquivalents']:
        raise ValueError('现金与短期投资口径异常')
    debt = bs['TotalDebt']
    shares = bs['OrdinarySharesNumber']*bs['factor']
    if shares<=0 or min(cash,debt)<0:raise ValueError('股本或净债务口径异常')
    nci = bs['TotalEquityGrossMinorityInterest']-bs['StockholdersEquity']
    pref = bs.get('PreferredStock')
    if pref is not None and pref<0:raise ValueError('优先股金额异常')
    if abs(nci)>.1*abs(bs['TotalEquityGrossMinorityInterest']):cautions.append('少数股东权益较大')
    if b['target']<=0 or b['netTarget']<=0:cautions.append('正常化利润未转正')
    fx = rates[currency]/rates[unit]
    adr = 5 if t=='TSM' else 1
    capital = bs['TotalEquityGrossMinorityInterest']+debt-cash
    turnover = clip(b['sales']/capital,.4,4) if capital>0 else 4.
    wacc = .10 + (.02 if b['profitable']<3 or b['op']<=0 else 0)
    nopat = x['OperatingIncome']*(1-b['tax'])
    b.update(factor=bs['factor'],filing=bs.get('filing',False),cashOnly='CashCashEquivalentsAndShortTermInvestments' not in bs,cash=cash,debt=debt,nci=nci,preferred=pref,shares=shares,
             bridge=cash-debt-nci-(pref or 0),fx=fx,adr=adr,perShare=fx*adr/shares,
             wacc=wacc,roic=.12,turnover=turnover,nopat=nopat,investedCapital=capital,
             roicTTM=nopat/capital if capital>0 else None,economicProfit=nopat-wacc*capital)
    # Same-currency ordinary-share basis. No imputation of missing EBITDA or book value.
    capitalization=row['price']/b['perShare']
    row['multiples']={key:round(n/d,3) if d and d>0 else None for key,n,d in [
        ('PE',capitalization,b['profit']),('PS',capitalization,b['sales']),
        ('PB',capitalization,bs.get('StockholdersEquity')),
        ('EV/EBITDA',capitalization-b['bridge'],x.get('EBITDA'))]}
    row['scenarios']=[forecast(b,s) for s in SCENARIOS]
    stress = forecast(b,('历史利润率',0,b['opHist']-b['target'],0,.025))
    row['cycle']=stress['value']
    if not stress['value'] or stress['value']<row['price']:
        cautions.append('营业利润率回到历史中位数时，估值不足以覆盖股价')
    core=row['scenarios'][1]
    bump=forecast(b,('利润率敏感性',0,.01,0,.025))
    slope=(bump['ev']-core['ev'])/.01
    if slope>0:
        row['requiredMargin']=b['target']+(row['price']/b['perShare']-core['equity'])/slope
    row['sensitivity']=[forecast(b,('折现率敏感性',0,0,dr,.025))['value'] for dr in (-.01,0,.01)]
    return row


def share_adjustment(events, balance, close):
    factor = 1
    for day, ratio in events:
        if balance < day <= close:
            if not isfinite(ratio) or ratio<=0:raise ValueError('拆股比例待核')
            factor *= ratio
    return factor


def check_actions(folder, refs, t, m, end, price, balance):
    data=read_payload(folder,refs[t+'.actions'])['chart']['result'][0]
    meta=data['meta']
    if meta['symbol']!=symbol(t,m) or meta['currency']!=MARKETS[m][2]:
        raise ValueError('行情代码或币种不符')
    tz=ZoneInfo(meta['exchangeTimezoneName'])
    def day(s):
        return str(datetime.fromtimestamp(s,tz).date())
    px=dict(zip(map(day,data['timestamp']),data['indicators']['quote'][0]['close'])).get(end)
    if price and (not px or abs(px/price-1)>.003):
        raise ValueError('两次采集的收盘价不一致或市场记录缺失')
    actions=[(day(e['date']),e['numerator']/e['denominator'])
             for e in data.get('events',{}).get('splits',{}).values()]
    if any(d>end for d,_ in actions):raise ValueError('收盘日后发生拆股，需更新行情')
    factor=share_adjustment(actions,balance,end)
    if t=='SNDK' and balance<'2026-11-19'<=end and factor!=8:
        raise ValueError('闪迪拆股记录待复核')
    return factor


def apply_filing(t, data, cutoff):
    unit,x,annual,bs=data
    if (t=='NVDA' and unit=='USD' and cutoff>'2026-11-17' and x['end']=='2026-10-31'
            and bs['end']<'2026-10-25'):
        # FY27 Q3 supplementary disclosure pp. 1-2. Quarter-end diluted average proxy.
        bs=dict(end='2026-10-25',CashAndCashEquivalents=29089e6,
                CashCashEquivalentsAndShortTermInvestments=(29089+24423+44219)*1e6,
                TotalDebt=32371e6,StockholdersEquity=266666e6,TotalEquityGrossMinorityInterest=266666e6,
                OrdinarySharesNumber=24186e6,filing=True)
    return unit,x,annual,bs


def build(folder,refs,prices,files,at):
    end = prices['end']
    cutoff = str(at.date())
    rates = forex(folder,refs,end)
    quotes = {r['t']:r for r in prices['rows']}
    rows=[]
    for seed in json.loads((ROOT/'src/catalog.json').read_text(encoding='utf8')):
        t = seed['t']
        try:
            data = apply_filing(t,inputs(folder,refs,t,seed['m'],cutoff),cutoff)
            try:
                data[3]['factor'] = check_actions(folder,refs,t,seed['m'],end,quotes.get(t,{}).get('end'),data[3]['end'])
            except (KeyError,IndexError,ValueError,TypeError,OSError,ZeroDivisionError):
                data[3]['factor'] = None
            row = analyse(seed,quotes.get(t,{}),data,files.get(t,{}),rates,cutoff,end)
            decision,tag,reason = opinion(row)
        except (KeyError,IndexError,ValueError,TypeError,OSError,StopIteration,ZeroDivisionError) as exc:
            row = dict(seed)
            decision,tag,reason = LABELS[3],'待核',str(exc) if type(exc)==ValueError else '报表字段或来源不完整'
        row.update(decision=decision,tag=tag,reason=reason,symbol=symbol(t,seed['m']))
        rows.append(row)
    rows.sort(key=lambda r:(LABELS.index(r['decision']),-r.get('mos',-10),r['t']))
    packet = dict(rows=rows,prices=prices['id'],end=end,at=at.isoformat(timespec='seconds'),
                  sources=digest(refs),rates=rates)
    packet['id']=digest(packet)
    return packet


def latest():
    try:
        packet=json.loads((HOME/'valuation/latest.json').read_bytes())
        proof=packet.pop('id')
        if digest(packet)==proof:return dict(packet,id=proof)
    except (OSError,KeyError,ValueError,TypeError,AttributeError):
        pass


def refresh(daily=False):
    from .profiles import read_files
    from .quarter import latest as price_panel
    p=price_panel()
    if not p:raise ValueError('请先生成三个月行情')
    old=latest()
    if daily and old and old['at'][:10]==str(now().date()) and old['prices']==p['id']:
        return old
    folder,refs=fetch()
    result=build(folder,refs,p,(read_files() or {}).get('files',{}),now())
    key=result['id']
    atomic(folder/(key+'.json'),result)
    atomic(folder/(key+'.sources.json'),refs)
    if sum(bool(r.get('scenarios')) for r in result['rows'])<.50*len(result['rows']):
        raise ValueError('估值覆盖率过低，保留上次快照')
    atomic(HOME/'valuation/latest.json',result)
    if HOME==ROOT/'.state' and (ROOT/'dist').exists():atomic(ROOT/'dist/valuation.json',result)
    with (folder/(key+'.csv')).open('w',encoding='utf-8-sig',newline='') as f:
        w=csv.writer(f)
        w.writerow(['代码','公司','行业','收盘日','收盘','交易币','财报期末_数据商','财报币','TTM自由现金流_原币元','预测首年营收_原币元','预测首年归母_原币元','谨慎_交易币','基准_交易币','乐观_交易币','安全边际_小数','估值','研究意见','理由','折现率_小数','首年增长_小数','首年营业利润率_小数','现价隐含营业利润率_小数','历史利润率压力估值','期末股本日期','拆股系数','报表币兑交易币','行情来源','现金流来源']+
                   [f'预测第{i}年{label}' for i in range(1,6) for label in ('营收_原币元','归母_原币元','每股盈利_交易币','FCFF_原币元')])
        for r in result['rows']:
            e=(r.get('earnings') or [{}])[0]
            b=r.get('base',{})
            years=r['scenarios'][1]['years'] if r.get('scenarios') else r.get('earnings',[])
            quote='https://finance.yahoo.com/quote/'+r['symbol']+'/'
            w.writerow([r['t'],r['n'],r['sector'],result['end'],r.get('price'),r.get('currency'),r.get('period'),r.get('unit'),
                        r.get('base',{}).get('fcf'),e.get('sales'),e.get('net'),
                        *[s['value'] for s in r.get('scenarios',[{'value':None}]*3)],
                        r.get('mos'),r['tag'],r['decision'],r['reason'],b.get('wacc'),b.get('growth'),b.get('target'),
                        r.get('requiredMargin'),r.get('cycle'),r.get('balance'),b.get('factor'),b.get('fx'),quote+'history/',quote+'cash-flow/']+
                       [year.get(k) for year in (years+[{}]*5)[:5] for k in ('sales','net','eps','fcff')])
    print('CSV',folder/(key+'.csv'))
    return result


def context(at):
    from .quarter import latest as panel
    p = latest()
    if not p or not 0 <= (at-datetime.fromisoformat(p['at'])).total_seconds() < 86400:
        return {}
    if p['prices']!=(panel() or {}).get('id') or not 0<days(str(at.date()),p['end'])<=5:
        return {}
    return {r['t']:dict(asOf=p['end'],snapshot=p['id'],period=r.get('period'),price=r.get('price'),
            currency=r.get('currency'),multiples=r.get('multiples'),forecastUnit=r.get('unit'),forward12=(r.get('earnings') or [None])[0],
            capitalReturns={k:r.get('base',{}).get(k) for k in ('nopat','investedCapital','roicTTM','wacc','economicProfit')},
            values=[x['value'] for x in r.get('scenarios',[])],decision=r['decision'],reason=r['reason'],
            model='研究假设：五年 FCFF，谨慎、基准、乐观。不得用作签核或交易授权。')
            for r in p['rows']}


if __name__=='__main__':
    from collections import Counter
    result=refresh()
    print(result['end'],Counter(r['decision'] for r in result['rows']))
