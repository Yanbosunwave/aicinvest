"""Frozen filing extracts for historical case studies, not current guidance."""
import math
from scipy.optimize import brentq
CASES={
 '300308':dict(period='2025 年度',published='2026-03-31',url='https://static.cninfo.com.cn/finalpage/2026-03-31/1225056495.PDF#page=1',
 facts='营业收入 3,823,993.56 万元，同比增长 60.25%。归母净利润 1,079,725.43 万元，同比增长 108.78%。',
 calculation=f'归母净利占收入 {1079725.43/3823993.56:.2%}。',
 bull='订单放量可能摊薄固定成本，净利润增速高于收入增速值得追踪。',
 bear='回款放慢或客户压价都可能抵消规模收益。尚未核对最新经营现金流。'),
 '00981':dict(period='2025 年第二季度，未经审核',published='2025-08-07',url='https://www.smics.com/uploads/689465ac/ER_SC.pdf#page=1',
 facts='销售收入 2,209.1 百万美元，上年同期 1,901.3 百万美元。毛利率由上季度 22.5% 降至 20.4%。',
 calculation=f'收入同比增长 {2209.1/1901.3-1:.2%}，毛利率环比下降 2.1 个百分点。',
 bull='收入同比增长说明销售规模扩大，后续需拆分出货量与均价。',
 bear='毛利率环比回落，扩产回报仍待核实。旧季度信息不能支持当前估值。'),
 'NVDA':dict(period='2026 财年第四季度，截至 2026-01-25',published='2026-02-25',url='https://investor.nvidia.com/news/press-release-details/2026/NVIDIA-Announces-Financial-Results-for-Fourth-Quarter-and-Fiscal-2026/',
 facts='季度收入 681 亿美元，其中数据中心收入 623 亿美元。2026 财年 GAAP 摊薄每股收益 4.90 美元。',
 calculation=f'按披露的取整值，数据中心收入占比约 {623/681:.1%}。',
 bull='若推理需求延续，平台与软件生态可能支撑加速计算产品的定价权。',
 bear='收入集中于数据中心。客户削减投资或转向自研芯片会同时影响销量与价格。')}
def dcf(fcf,g,r,terminal):
    if not all(math.isfinite(x) for x in (fcf,g,r,terminal)) or fcf<=0 or not r>terminal or min(g,terminal)<=-1:
        raise ValueError('现金流或折现假设无效')
    flows=[fcf*((1+g)/(1+r))**i for i in range(1,6)]
    return sum(flows)+flows[-1]*(1+terminal)/(r-terminal)
def reverse(price,fcf,discount,terminal):
    if price<=0:raise ValueError('价格必须为正')
    return brentq(lambda g:dcf(fcf,g,discount,terminal)-price,-.99,5)

def sensitivity():
    return [dict(g=g,r=r,value=round(dcf(1,g,r,.025),2)) for r in (.09,.11,.13) for g in (.04,.08,.12)]
