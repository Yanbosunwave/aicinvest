from .market import HOME,now
from .research import CASES
def write_brief(out):
    s=out['snap']
    rows=s['rows']
    state=out.get('research',{}).get('state')
    title='公开行情简报' if state=='quotes_only' else '研究简报'
    note={'quotes_only':'本轮仅更新公开行情、净值、风险与合规旧订单，未发起模型审议。',
        'unconfigured':'本轮未配置模型，未发起模型审议。'}.get(state,'历史披露仅供回顾，签核状态按公司单列。未通过的提案不得成交。')
    lines=['# 智研资本 · '+out['slot']+' '+title,'',s['at']+' 采集。覆盖 '+str(len(rows))+' 条候选，未核实全市场分母。','',
           note,'','## 优先核查']
    for r in rows[:8]:
        lines.append(f"- {r['n']}（{r['t']}）涨跌 {r['ch']:+.2f}%，相对同市场样本中位数 {r['relative']:+.2f} 个百分点。来源 {r['src']}")
    for company in out['companies']:
        t=company['t']
        case=company.get('filing',CASES[t])
        lines.extend(['','## '+t+' · '+company['question'],'',case['period']+'。'+case['facts']+case['calculation'],
            '',case['bull']+case['bear']+company['check'],'','[数据来源]('+case['url']+')'])
        if t in s.get('quarter',{}):
            q=s['quarter'][t]
            p=q['prices']
            lines.extend(['',f"{q['start']} 至 {q['end']} 原币涨跌 {p['ret']:+.2f}%，相对{q['benchmark']} {p['excess']:+.2f} 个百分点，最大回撤 {p['dd']:.2f}%。历史表 {q['panel'][:12]}。"])
            c=q['cash']
            if c:lines.append(f"截至 {c['period']} 四季自由现金流 {c['ttm']:.2f} 亿{c['unit']}。[季报]({c['report']}) · [年报]({c['annual']})")
        if t in s.get('valuation',{}):
            v=s['valuation'][t]
            lines.append(f"现金流初筛 · {v['asOf']}　{v['decision']}。{v['reason']}　快照 {v['snapshot'][:12]}")
            if v['values']:
                values=' / '.join('不适用' if x is None else f'{x:.2f}' for x in v['values'])
                lines.append(f"谨慎 / 基准 / 乐观每股估值　{values} {v['currency']}。仅供研究。")
        lines.extend(['','复核结果　'+company['decision']])
        if not company['voices']:lines.extend(['','没有付费模型复核结果。'])
        for v in company['voices']:lines.extend(['',v['role']+'（'+v['model']+'）',v['text']])
    lines.extend(['','证据快照 '+out['hash']])
    folder=HOME/'briefs'
    folder.mkdir(exist_ok=True)
    (folder/(s['at'][:10]+'-'+out['hash'][:12]+'.md')).write_text('\n'.join(lines),encoding='utf8')
