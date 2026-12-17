"""Point-in-time transcription of consolidated financials. No order permissions.
Original units below are CNY, CNY thousand and USD million respectively.
"""
from datetime import date

CN='https://static.cninfo.com.cn/finalpage/'
NV='https://investor.nvidia.com/news/press-release-details/2026/NVIDIA-Announces-Financial-Results-for-'
# Revenue, group earnings, attributable earnings, CFO, cash purchases of long-lived
# assets, principal paid for PP&E and intangibles (NVIDIA's FCF reconciliation).
ISSUERS={
    '300308':dict(unit='人民币',scale=1,period='2026-09-30',published='2026-10-30',
        report=CN+'2026-10-30/1225643953.PDF',annual=CN+'2026-03-31/1225056459.PDF',
        locator='季报第 2、11、13 页，年报第 98 页',
        current=[69547057722.09,24095409138.58,22237939006.75,8008444194.49,9160875564.49,0],
        prior=[25004800851.32,7569731091.52,7131932436.70,5454821227.43,1614538256.06,0],
        last_year=[10896126160.03,2759994695.91,0],
        thesis='光模块放量后，客户回款能否覆盖扩产？跟踪应收、存货和经营现金流。'),
    '00981':dict(unit='人民币',scale=1000,period='2026-09-30',published='2026-11-13',
        report=CN+'2026-11-13/1225669092.PDF',annual=CN+'2026-03-27/1225037100.PDF',
        locator='688981 合并口径。季报第 3、14–16 页，年度财务报表第 15 页',
        current=[60618050,10795435,7314195,28625494,29141761,0],
        prior=[49510416,5770359,3818071,12287551,42199340,0],
        last_year=[20080979,59950583,0],
        thesis='现金缺口缩小有多少来自购建支出减少？跟踪产能利用率和毛利率。'),
    'NVDA':dict(unit='美元',scale=1000000,period='2026-10-25',published='2026-11-17',
        report=NV+'Third-Quarter-Fiscal-2027/default.aspx',annual=NV+'Fourth-Quarter-and-Fiscal-2026/',
        locator='FY27 Q3 与 FY26 全年合并现金流量表，含设备及无形资产本金支付',
        current=[293681,183297,183297,122675,8856,147],
        prior=[147811,77107,77107,66530,4758,97],
        last_year=[102718,6042,101],diluted_millions=24287,
        thesis='数据中心需求能否维持现金增长？下季核对毛利率、存货和股权投资现金支出。')
}

def metrics(t):
    src=ISSUERS[t]
    a,b=src['current'],src['prior']
    def fcf(x):return (x[-3]-x[-2]-x[-1])*src['scale']/1e8
    def growth(i):return 100*(a[i]/b[i]-1)
    return dict(t=t,**{k:src[k] for k in ('unit','period','published','report','annual','locator','thesis')},
        revenueGrowth=growth(0),profitGrowth=growth(2),cfoGrowth=growth(3),
        cfo=a[3]*src['scale']/1e8,capex=(a[4]+a[5])*src['scale']/1e8,
        conversion=a[3]/a[1]*100,priorConversion=b[3]/b[1]*100,
        fcf=fcf(a),priorFcf=fcf(b),ttm=fcf(src['last_year'])-fcf(b)+fcf(a))

def review(panel):
    from .research import dcf, reverse
    end=panel['end']
    rows={r['t']:r for r in panel['rows']}
    result={}
    for t,src in ISSUERS.items():
        if src['published']>=end or (date.fromisoformat(end)-date.fromisoformat(src['published'])).days>100:continue
        item=metrics(t)
        if t=='NVDA' and t in rows:
            base=item['ttm']*100/src['diluted_millions']
            item.update(base=base,price=rows[t]['end'],
                implied=[dict(rate=rate,growth=100*reverse(rows[t]['end'],base,rate/100,.03)) for rate in (9,10,11)],
                sensitivity=[dict(growth=g,value=dcf(base,g/100,.10,.03)) for g in (0,5,10,15)])
        result[t]=item
    return result
