"""Read-only operating view. No synthetic status or extrapolated spend."""
import json
from datetime import datetime
from . import workflow,events as ev,paper,investment,bulletin,adapters,mandate
from .market import TZ

ROLES=[
('数据与情报','行情 财报 资讯 质检','market-radar financial-data','原始接口 → 证据索引','来源中断则保留旧版本','成功源数'),
('宏观与行业研究','宏观 行业 供应链 政策','industry-research supply-chain','公告与政策 → 传导假设','缺原文则降为线索','完成本地复核数'),
('公司研究与估值','基本面 财务 估值 会计核查','company-research valuation value-investing','财报与价格 → 盈利预测、观点','缺口径则拒绝定价','观点覆盖数'),
('量化研究','因子 信号 回测','market-radar investment-review','价格序列 → 相对表现与风险','短样本停止推断','有行情的证券数'),
('投资决策与组合管理','组合经理 配置 反方','investment-debate portfolio-management','独立意见 → 目标仓位','缺票则暂缓','签核通过数'),
('模拟交易与执行','执行 对账','paper-trading','签核与权限 → 分账撮合','状态不符不成交','双账成交笔数'),
('独立风险管理','市场风险 合规 压力测试','risk-control','持仓与证据 → 否决或通过','估值缺失拒绝增险','风险检查次数'),
('绩效归因与改进','绩效归因 流程改进','performance-attribution evolution','成交与预测 → 归因和改进建议','样本不足保留空值','有观测的账本日数')]


def decode(r,*keys):
    obj=dict(r)
    for k in keys:obj[k]=json.loads(obj[k])
    return obj


def attempted(row):
    record=row['record']
    return bool(record['signed'] or record.get('voices') or record.get('researchAttempted'))


def review_state(row,filled=frozenset()):
    record=row['record']
    voices=record.get('voices',[])
    if record['signed']:
        if row['action']=='DEFER':return '证据不足'
        if record.get('scope')=='observation' and row['action'] in ('WATCH','AVOID'):return '全池分层观察'
        if row['action'] in ('HOLD','WATCH','AVOID'):return '投委会主动不交易'
        if record.get('order') in filled:return '已模拟成交'
        return '已签核待开盘' if record.get('order') else '证据不足'
    if len(voices)==5:
        try:
            if json.loads(voices[4]['text']).get('approved') is False:return '独立风控否决'
        except (ValueError,TypeError,KeyError):pass
        return '证据不足'
    if voices:return '部分研究完成'
    return '模型调用失败' if record.get('researchAttempted') else '未配置模型'


def departments(c,at,state):
    jobs=list(c.execute("""select stage,status,updated,title from jobs join inbox on id=event
          order by updated desc"""))
    stats=[('select count(*),max(success) from sources where success is not null',),
           ("select count(*),max(updated) from jobs where stage='local' and status='Completed'",),
           ('select count(distinct t),max(stamp) from thesis',),
           ("select count(*),max(stamp) from marks where t not in ('sh000300','hkHSI','us.INX')",),
           ("select count(*),max(stamp) from review where json_extract(record,'$.signed')=1",),
           ("select count(*),max(stamp) from pulses where kind='settle'",),
           ("select count(*),max(stamp) from pulses where kind='risk'",),
           ('select count(*),max(day) from track',)]
    result=[]
    index=1
    for i,(name,roles,skills,flow,failure,kpi) in enumerate(ROLES):
        code=f'{i+1:02d}'
        count,last=c.execute(*stats[i]).fetchone()
        if i==5:count=sum(len(b['fills']) for b in state['books'].values())
        tasks=[j for j in jobs if (i in (1,2,3) and j['stage']=='local') or
               (i in (4,6) and j['stage']=='committee')]
        current=next((j for s in ['Running','Retrying','Waiting','Failed','Blocked'] for j in tasks if j['status']==s),None)
        status=current['status'] if current else ('Completed' if last else 'Idle')
        if i==0:
            if c.execute('select count(*) from sources where owner is not null and due>?',[at.timestamp()]).fetchone()[0]:status='Running'
            elif any(r['failures'] for r in c.execute('select name,failures from sources')
                     if r['name'] not in adapters.RETIRED):status='Retrying'
        calls=[dict(r) for r in c.execute("""select model,count(*) n,sum(status='ok') ok,round(sum(estimate),4) cost
            from calls join spend on uid=spend.rowid where department=? and month=? group by model""",(code,at.strftime('%Y-%m')))]
        posts=[f'A{index+n:02d} '+role for n,role in enumerate(roles.split())]
        index+=len(posts)
        logic=mandate.DEPARTMENTS[i]
        details=[dict(code=code,name=role,rule=rule) for code,role,rule in logic['posts']]
        result.append(dict(code=code,name=name,posts=posts,skills=skills,flow=flow,failure=failure,
            principle=logic['principle'],inputs=logic['inputs'],steps=logic['steps'],output=logic['output'],
            stop=logic['stop'],postDetails=details,status=status,last=last,calls=calls,
            task=current['title'] if current else None,kpi=kpi,count=count))
    return result


def view(c,at,day='',event='',ticker=''):
    if event:
        row=c.execute('select * from inbox where id=?',[event]).fetchone()
        if not row:return {}
        orders=ev.read(c,'paper',paper.empty())['orders']
        return dict(event=decode(row,'impact'),
            evidence=[decode(r,'raw') for r in c.execute('select * from evidence where event=?',[event])],
            jobs=[decode(r,'result') for r in c.execute('select * from jobs where event=?',[event])],
            decisions=[decode(r,'record') for r in c.execute('select * from review where event=?',[event])],
            orders=[o for o in orders if o.get('event')==event])
    if ticker:return [decode(r,'data') for r in c.execute('select * from thesis where t=? order by stamp desc limit 50',[ticker])]
    state=ev.read(c,'paper',paper.empty())
    start=at.replace(hour=0,minute=0,second=0,microsecond=0).isoformat()
    last=c.execute('select * from daily where day=?',[day]).fetchone() if day else c.execute('select * from daily order by day desc limit 1').fetchone()
    heartbeat=ev.read(c,'heartbeat')
    rows=[decode(x,'impact') for x in c.execute("""select * from inbox where stamp>=? or (level=4 and expires>?)
        order by (level>=3 and expires>?) desc,level desc,stamp desc""",[start,at.isoformat(),at.isoformat()])]
    counts=dict(c.execute('select level,count(*) from inbox where stamp>=? group by level',[start]))
    sources=[dict(r) for r in c.execute('select * from sources order by failures desc,kind')]
    for s in sources:
        s.update(due=datetime.fromtimestamp(s['due'],TZ).isoformat(),
            retired=s['name'] in adapters.RETIRED,successor=adapters.RETIRED.get(s['name']))
        if s['kind']=='market':
            latest=c.execute("select max(stamp) from marks where json_extract(data,'$.m')=?",[s['name']]).fetchone()[0]
            s.update(providerTime=latest)
    recent=[dict(r) for r in c.execute("""select stamp,model,role,department,attempt,event,status,estimate,tokens
        from calls join spend on uid=spend.rowid order by uid desc limit 40""")]
    ideas=[]
    if any(r['failures'] for r in sources if not r['retired']):ideas.append('按失败来源复测时区、权限与字段，再用同日样本比对覆盖率。')
    if any(r['status']!='ok' for r in recent):ideas.append('用失败样本回放输出格式与长度，统计完整签核率和每次成本。')
    history=[decode(x,'record') for x in c.execute('select * from review order by stamp desc limit 60')]
    filled={f['id'] for b in state['books'].values() for f in b['fills']}
    for row in history:row['state']=review_state(row,filled)
    if any(attempted(x) and not x['record']['signed'] for x in history):ideas.append('核对未签核的证据与角色，保持禁单，补审前验证快照时效。')
    today=[decode(x,'record') for x in c.execute('select * from review where stamp>=?',[start])]
    total=sum(x['record']['signed'] for x in today)
    research_count=sum(attempted(x) for x in today)
    provisional=bulletin.build(c,last['cutoff'] if last else start,at.isoformat())[0]
    live=ev.read(c,'live',{})
    previous=ev.read(c,'last_review',{})
    companies=live.get('companies') or previous.get('companies',[])
    observation=(live if live.get('companies') else previous).get('observation') or mandate.coverage(live.get('snap',{}),companies)
    return dict(reviewCount=total,researchCount=research_count,observation=observation,heartbeat=heartbeat,active=bool(heartbeat and (at-datetime.fromisoformat(heartbeat)).total_seconds()<150),
        lastSuccess=ev.read(c,'last_success'),authority=ev.read(c,'authority',investment.OFF),
        sources=sources,today=str(at.date()),brief=decode(last,'detail') if last else None,preview=provisional,
        days=[r[0] for r in c.execute('select day from daily order by day desc')],
        events=rows,levels=counts,raw=c.execute('select count(*) from evidence where received>=?',[start]).fetchone()[0],
        jobs=[dict(r) for r in c.execute("""select event,stage,status,updated,title,attempts from jobs join inbox on id=event
            order by (status='Running') desc,(status='Waiting') desc,updated desc limit 40""")],
        alerts=[r['title'] for r in rows if r['level']==4 and r['expires']>at.isoformat()],
        validation=ev.read(c,'replay',{}),firms=list(ev.CAT),departments=departments(c,at,state),reviews=history,calls=recent,ideas=ideas,
        errors=[dict(r) for r in c.execute("""select t,stamp,json_extract(data,'$.error') error from thesis
          where json_extract(data,'$.error') is not null order by stamp desc limit 40""")],
        risk=ev.read(c,'risk'),attribution={k:workflow.attribution(c,k,b) for k,b in state['books'].items()})
