import React,{useEffect,useState} from 'react'
import './operations.css'
import {RiskPanel} from './Risk'
import {useI18n} from './i18n'

const date=(s:any)=>s?.slice(0,19).replace('T',' ')||'—'
const money=(x:number)=>x==null?'—':x.toLocaleString('zh-CN',{maximumFractionDigits:2})
const detail=(obj:any)=><pre data-original-text="source">{JSON.stringify(obj,null,2)}</pre>
const grade=(n:number)=><b className={n>=3?'warn':''}>L{n}</b>
function Evidence({id}:{id:string}){
 const {lang,t}=useI18n(),zh=lang==='zh'
 const [info,set]=useState<any>()
 useEffect(()=>{fetch('/api/operations?event='+id).then(r=>r.json()).then(set).catch(()=>set({}))},[id])
 if(!info?.event)return <small>{zh?'正在核对事件记录…':'Checking event record…'}</small>
 return <div className="trail" data-original-text={zh?undefined:'evidence'}>
 <b>{zh?'原始证据':'Source Evidence'} · {zh?'第':'Version'} {info.event.version} {zh?'版':''}</b>
 {info.evidence.map((r:any)=><div key={r.id}>{r.url.startsWith('https://')?<a href={r.url} target="_blank" rel="noreferrer">{r.source} ↗</a>:t(r.source)}　{t(r.verification)}　{r.published}<details><summary>{zh?'查看原始字段':'View Raw Fields'}</summary>{detail(r)}</details></div>)}
 <p>{t(info.event.reason)}　·　{zh?'直接涉及':'Directly affected'} {info.event.impact.direct.map(t).join(' / ')||(zh?'未匹配':'No match')}</p>
 <details><summary>{zh?'产业传导与间接影响':'Industry Transmission & Indirect Impact'}</summary>{detail(info.event.impact)}</details>
 {info.jobs.map((j:any)=><details key={j.stage}><summary>{j.stage==='local'?(zh?'研究与风控复核':'Research & Risk Review'):(zh?'投委会与独立风控':'Committee & Independent Risk')} · {t(j.status)}　{t(j.result.note)}</summary>{detail(j.result)}</details>)}
 <details><summary>{zh?'审议':'Reviews'} {info.decisions.length} · {zh?'模拟提案':'Paper proposals'} {info.orders.length}</summary>{detail([...info.decisions,...info.orders])}</details>
 </div>
}
function Job({j}:any){
 const {lang,t}=useI18n(),zh=lang==='zh'
 const [open,set]=useState(false)
 return <details onToggle={e=>set(e.currentTarget.open)}><summary>{t(j.status)}　{j.stage==='local'?(zh?'本地研究':'Local Research'):t('投资委员会')}　{t(j.title)} · {date(j.updated)}</summary>{open&&<Evidence id={j.event}/>}</details>
}
function Event({e}:{e:any}){
 const {lang,t}=useI18n(),zh=lang==='zh'
 const [open,set]=useState(false)
 return <details onToggle={x=>set(x.currentTarget.open)} data-original-text={zh?undefined:'filing'}><summary>{grade(e.level)}　{zh?'':'Original filing · '}{t(e.title)}　<small>{e.impact.sectors.map(t).join(' / ')} · {date(e.stamp)}</small></summary>{open&&<Evidence id={e.id}/>}</details>
}

export function Operations({page,d,action,go,pending}:any){
 const {lang,t:tr}=useI18n(),zh=lang==='zh'
 const [o,set]=useState<any>(),[day,pickDay]=useState(''),[level,filter]=useState(-1),[t,choose]=useState('NVDA')
 const [thesis,remember]=useState<any>([]),[offline,fail]=useState(false)
 useEffect(()=>{
  if(![0,4,5,6,7,8].includes(page))return
  let stale=false
  const load=()=>fetch('/api/operations?day='+day,{cache:'no-store'}).then(r=>{if(!r.ok)throw Error();return r.json()})
    .then(x=>{if(!stale){set(x);fail(false)}}).catch(()=>{if(!stale)fail(true)})
  load();const timer=setInterval(load,15000)
  return ()=>{stale=true;clearInterval(timer)}
 },[page,day,pending])
 useEffect(()=>{if(page===7)fetch('/api/operations?ticker='+encodeURIComponent(t)).then(r=>r.json()).then(remember).catch(()=>remember([]))},[page,t])
 if(![0,4,5,6,7,8].includes(page))return null
 if(offline)return <article>{zh?'当前服务未返回运营数据。':'The service did not return operations data.'}<a href="http://127.0.0.1:8766/">{zh?'打开本机新版监控工作台 ↗':'Open Local Monitoring Workspace ↗'}</a></article>
 if(!o)return null
 const b=o.brief,mode=o.authority.mode,activities=o.events.filter((x:any)=>level<0||x.level===level)
 const auto=<article className="auto"><div className="opshead"><h3>{zh?'AI 自主投资 · 仅模拟':'AI Autonomous Investment · Paper Only'}</h3>
 <b>{tr(mode==='enabled'?'已启用':mode==='paused'?'已暂停':'已关闭')}</b></div>
 <p>{zh?'仅新提案有效。暂停或关闭会使 AI 待执行订单失效，人工审批独立保留。':'Only new proposals are eligible. Pausing or closing expires pending AI orders; human approvals remain independent.'}</p>
 {mode!=='enabled'&&<button disabled={pending} onClick={()=>action('authority/enabled',{})}>{mode==='paused'?(zh?'恢复模拟':'Resume Paper Trading'):(zh?'启用自主模拟':'Enable Autonomous Paper Trading')}</button>}
 {mode==='enabled'&&<button disabled={pending} onClick={()=>action('authority/paused',{})}>{zh?'立即暂停':'Pause Now'}</button>}
 {mode!=='closed'&&<button className="soft" disabled={pending} onClick={()=>action('authority/closed',{})}>{zh?'关闭自动模拟':'Close Automated Paper Trading'}</button>}
 </article>
 const decisions=<article><h3>{zh?'审议轨迹 · 今日':'Review Trail · Today'} {o.reviewCount} {zh?'项决策':'decisions'} · {o.researchCount} {zh?'条研究':'research records'}</h3>
 {o.reviews.length===0&&<p>{zh?'新版尚无审议记录。历史模型意见仍保留在投委会。':'No reviews under the new workflow. Historical model opinions remain in the Investment Committee.'}</p>}
 {o.reviews.map((r:any)=><details key={r.id}><summary>{date(r.stamp)}　<b>{r.t} · {tr(r.state)}</b>　{tr(r.action)}　{tr(r.record.check)}</summary>
 <p>{zh?'持股':'Position'} {r.record.current} → {r.record.target}　{zh?'预计金额':'Estimated value'} ¥{money(r.record.amount)}　{tr(r.record.invalidate)}</p>{detail(r.record)}</details>)}</article>
 return <div className="ops">
 {o.sources.some((s:any)=>!s.retired&&s.failures>=3)&&<article className="urgent">{zh?'数据源连续失败':'Repeated Source Failures'}　{o.sources.filter((s:any)=>!s.retired&&s.failures>=3).map((s:any)=>s.name+' · '+s.error).join('，')}</article>}
 {o.alerts.length>0&&<article className="urgent"><strong>{zh?'重大风险 · L4':'Major Risk · L4'}</strong>　{o.alerts.map(tr).join(' · ')}</article>}
 {page===0&&<article className="dispatch"><div className="opshead"><strong>{b?b.day+(zh?' ｜ 智研资本每日简报':' | AIC Invest Daily Brief')+(b.detail.late?(zh?' · 补报':' · Late Report'):''):(zh?'今日工作记录 · 尚未结报':'Today’s Work Record · Not Closed')}</strong>
 <button className="soft" onClick={()=>go(8)}>{o.active?(zh?'监控运行中':'Monitor Active'):(zh?'监控心跳待核':'Heartbeat Unverified')}　{zh?'市场监测 ↗':'Market Monitoring ↗'}</button></div>
 <details><summary>{tr(b?.body||o.preview)}</summary>
 <small>{tr('北京时间')} · {b?date(b.start)+' — '+date(b.cutoff)+(zh?'（不含）':' (exclusive)'):(zh?'首份简报将在晚间工作流后归档':'The first brief is archived after the evening workflow')}</small>
 {b&&<><p>{zh?'行情交易日':'Market Sessions'}　{Object.entries(b.detail.sessions).map(([k,v]:any)=>tr(k)+' '+v.join(' / ')).join('　')||tr('待核')}</p>
 <p>{zh?'持仓检查':'Position Checks'} {b.detail.riskChecks} {zh?'轮':'rounds'}　{zh?'异常来源':'Failed Sources'} {b.detail.failures.join('、')||(zh?'无已记录异常':'No recorded failures')}</p>
 {b.detail.important.map((i:any)=><details key={i.id} data-original-text={zh?undefined:'filing'}><summary>{zh?'':'Original filing · '}{i.title}</summary><Evidence id={i.id}/></details>)}
 {detail(b.detail)}</>}</details>
 {o.days.length>0&&<select value={day} onChange={e=>pickDay(e.target.value)} aria-label={zh?'历史简报':'Historical briefs'}><option value="">{zh?'最新简报':'Latest Brief'}</option>{o.days.map((s:string)=><option key={s}>{s}</option>)}</select>}</article>}
 {page===8&&<>
 <article><div className="opshead"><h3>{zh?'市场监测中心':'Market Monitoring Center'}</h3><b>{o.active?(zh?'后台心跳正常':'Background Heartbeat OK'):(zh?'未见近期心跳':'No Recent Heartbeat')}</b></div>
 <p>{zh?'最近成功':'Last Success'} {date(o.lastSuccess)}　·　{zh?'供应商延时快照，实际延迟未知。监控信号不直接用于成交。':'Delayed vendor snapshot; actual latency is unknown. Monitoring signals do not directly execute trades.'}</p>
 <div className="levels"><button className={level<0?'':'soft'} onClick={()=>filter(-1)}>{zh?'当日入库':'Ingested Today'} {o.raw} → {Object.values(o.levels).reduce((x:number,y:any)=>x+y,0) as number}</button>
 {[4,3,2,1,0].map(i=><button className={level===i?'':'soft'} key={i} onClick={()=>filter(i)}>L{i}　{o.levels[i]||0}</button>)}</div>
 <details><summary>{zh?'数据源':'Data Sources'} {o.sources.filter((s:any)=>!s.retired).length}　·　{o.sources.filter((s:any)=>!s.retired&&s.failures).length} {zh?'个异常':'failures'}</summary>
 <div className="sourcegrid">{o.sources.map((s:any)=><div key={s.name}><strong>{s.name}</strong>　<b className={!s.retired&&s.failures?'warn':''}>{s.retired?(zh?'已停用 · 改用 ':'Retired · Replaced by ')+s.successor:s.error||(s.success?(zh?'已响应':'Responded'):tr('待核'))}</b>
 <small>{zh?'间隔':'Interval'} {s.frequency}s　{zh?'连续失败':'Consecutive failures'} {s.failures}<br/>{zh?'检查':'Checked'} {date(s.checked)}<br/>{zh?'成功':'Succeeded'} {date(s.success)}<br/>{zh?'下次':'Next'} {date(s.due)}{s.providerTime&&<><br/>{zh?'供应商':'Provider'} {s.providerTime}</>}</small></div>)}</div></details>
 <details><summary>{zh?'任务队列 · 最近':'Task Queue · Latest'} {o.jobs.length}</summary>{o.jobs.map((j:any)=><Job key={j.event+j.stage} j={j}/>)}</details>
 <h4>{zh?'今日入库与未过期重大事件 · 按级别筛选':'Today’s Ingested and Active Major Events · Filter by Level'}</h4><div className="oplist">{activities.map((e:any)=><Event key={e.id} e={e}/>)}{!activities.length&&<small>{zh?'当前范围内暂无匹配事件':'No events match the current scope'}</small>}</div></article>
 <article className="observation"><div className="opshead"><h3>{zh?'全池分层观察':'Tiered Full-universe Observation'}</h3><b>{zh?'最近五角色':'Latest Five-role Reviews'} {o.observation.committee} / {o.observation.limit}</b></div>
 <p>{o.observation.codes} {zh?'个证券代码':'tickers'}、{o.observation.companies} {zh?'家公司':'companies'}　·　{zh?'有效行情':'Valid Quotes'} {o.observation.quoted}　·　{zh?'本地研究':'Local Research'} {o.observation.local}　·　{zh?'待补行情':'Pending Quotes'} {o.observation.pending}</p>
 <div className="sector-review">{o.observation.sectors.map((s:any)=><div key={s.name}><strong>{tr(s.name)}</strong><small>{zh?'行情':'Quotes'} {s.quoted}/{s.total}</small><b>{s.selected?(zh?'五角色 · ':'Five roles · ')+s.selected:(zh?'本地持续跟踪':'Continuous Local Tracking')}</b></div>)}</div>
 <small>{tr(o.observation.note)}<br/>{zh?'模拟交易授权池仍为':'Paper-trading authorization remains limited to'} {o.observation.tradePool.join(' / ')}。</small></article>
 <article><h3>{zh?'公司组织架构':'Organization'}</h3><div className="orgline">{zh?'黄彦博':'Yanbo Huang'} · Founder & CIO　→　AI COO · {zh?'规则调度与预算检查':'Rule Scheduling & Budget Controls'}</div>
 <div className="sourcegrid org">{o.departments.map((r:any)=><div key={r.code}><div className="opshead"><strong>{r.code}　{tr(r.name)}</strong><b>{tr(r.status)}</b></div>
 <p>{r.posts.map(tr).join(' · ')}</p><small>{tr(r.flow)}<br/>{r.task?<span data-original-text={zh?undefined:'filing'}>{zh?'':'Original filing · '}{r.task}</span>:tr(r.kpi)+' '+r.count}<br/>{zh?'最近成果':'Latest Output'} {date(r.last)}</small>
 <details className="department-logic"><summary>{zh?'完整投资逻辑':'Complete Investment Logic'} · {r.postDetails.length} {zh?'个岗位':'roles'}</summary><p>{tr(r.principle)}</p>
 <small>{zh?'输入':'Inputs'}　{tr(r.inputs)}</small><ol>{r.steps.map((s:string)=><li key={s}>{tr(s)}</li>)}</ol>
 <div className="postlogic">{r.postDetails.map((p:any)=><div key={p.code}><b>{p.code} {tr(p.name)}</b><p>{tr(p.rule)}</p></div>)}</div>
 <p><b>{zh?'交付':'Deliverables'}</b>　{tr(r.output)}</p><p className="logic-stop"><b>{zh?'停止与否决':'Stop & Veto Conditions'}</b>　{tr(r.stop)}</p></details>
 <details><summary>{zh?'工具与成本':'Tools & Costs'}</summary><p>{tr(r.skills)}</p>{tr(r.failure)}
 {r.calls.length?r.calls.map((x:any)=><p key={x.model}>{x.model} · {zh?'有效':'Valid'} {x.ok}/{x.n} · ¥{x.cost}</p>):<p>{zh?'本月无新版调用记录':'No new-workflow calls this month'}</p>}</details></div>)}</div></article>
 </>}
 {page===4&&decisions}
 {page===5&&<RiskPanel books={d.paper.books} risk={o.risk} names={d.names}/>}
 {page===6&&<>{auto}<details className="review-history"><summary>{zh?'查看今日审议轨迹':'View Today’s Review Trail'} · {o.reviewCount} {zh?'项决策':'decisions'} · {o.researchCount} {zh?'条研究':'research records'}</summary>{decisions}</details></>}
 {page===7&&<><article><h3>{zh?'组织改进中心 · 待创始人复核':'Organization Improvement · Founder Review Required'}</h3>{o.ideas.map((x:string)=><p key={x}>{tr(x)}</p>)}
 <details><summary>{zh?'归因与基准 · 双账本':'Attribution & Benchmarks · Dual Ledgers'}</summary>{detail(o.attribution)}</details>
 <details><summary>{zh?'同口径盈利预测偏差':'Comparable Earnings Forecast Errors'} · {o.errors.length}</summary>{detail(o.errors)}</details>
 <details><summary>{zh?'模型调用与异常 · 最近':'Model Calls & Errors · Latest'} {o.calls.length}</summary>{detail(o.calls)}</details>
 <h4>{zh?'投资观点历史':'Investment View History'}</h4><select aria-label={zh?'观点公司':'Viewed company'} value={t} onChange={e=>choose(e.target.value)}>{o.firms.map((s:string)=><option key={s}>{s}</option>)}</select>
 <details><summary>{zh?'20 日相对强弱 · 时间留出检验':'20-day Relative Strength · Temporal Holdout'}（{t}）</summary><p>{zh?'前 70% 与后 30% 分开统计。信号出现后下一日收盘到再下一日收盘，比较本地指数。未扣费，不能用于下单。':'The first 70% and last 30% are reported separately. Returns run from the close after a signal to the following close and are compared with the local index. Fees are excluded; results cannot be used for orders.'}</p>{detail(o.validation?.[t]||(zh?'缺可比样本':'No comparable sample'))}</details>
 {thesis.map((x:any)=><details key={x.version}><summary>{date(x.stamp)}　{tr(x.data.view)}　{tr(x.data.hypothesis)}</summary>{detail(x.data)}</details>)}</article>{decisions}</>}
 </div>
}
