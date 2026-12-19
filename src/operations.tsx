import React,{useEffect,useState} from 'react'
import './operations.css'

const date=(s:any)=>s?.slice(0,19).replace('T',' ')||'暂无记录'
const money=(x:number)=>x==null?'—':x.toLocaleString('zh-CN',{maximumFractionDigits:2})
const detail=(obj:any)=><pre>{JSON.stringify(obj,null,2)}</pre>
const grade=(n:number)=><b className={n>=3?'warn':''}>L{n}</b>
function Evidence({id}:{id:string}){
 const [info,set]=useState<any>()
 useEffect(()=>{fetch('/api/operations?event='+id).then(r=>r.json()).then(set).catch(()=>set({}))},[id])
 if(!info?.event)return <small>正在核对事件记录…</small>
 return <div className="trail">
 <b>原始证据 · 第 {info.event.version} 版</b>
 {info.evidence.map((r:any)=><div key={r.id}>{r.url.startsWith('https://')?<a href={r.url} target="_blank" rel="noreferrer">{r.source} ↗</a>:r.source}　{r.verification}　{r.published}<details><summary>查看原始字段</summary>{detail(r)}</details></div>)}
 <p>{info.event.reason}　·　直接涉及 {info.event.impact.direct.join(' / ')||'未匹配'}</p>
 <details><summary>产业传导与间接影响</summary>{detail(info.event.impact)}</details>
 {info.jobs.map((j:any)=><details key={j.stage}><summary>{j.stage==='local'?'研究与风控复核':'投委会与独立风控'} · {j.status}　{j.result.note}</summary>{detail(j.result)}</details>)}
 <details><summary>审议 {info.decisions.length} 条 · 模拟提案 {info.orders.length} 笔</summary>{detail([...info.decisions,...info.orders])}</details>
 </div>
}
function Job({j}:any){
 const [open,set]=useState(false)
 return <details onToggle={e=>set(e.currentTarget.open)}><summary>{j.status}　{j.stage==='local'?'本地研究':'投委会'}　{j.title} · {date(j.updated)}</summary>{open&&<Evidence id={j.event}/>}</details>
}
function Event({e}:{e:any}){
 const [open,set]=useState(false)
 return <details onToggle={x=>set(x.currentTarget.open)}><summary>{grade(e.level)}　{e.title}　<small>{e.impact.sectors.join(' / ')} · {date(e.stamp)}</small></summary>{open&&<Evidence id={e.id}/>}</details>
}

export function Operations({page,d,action,go,pending}:any){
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
 if(offline)return <article>当前服务未返回运营数据。<a href="http://127.0.0.1:8766/">打开本机新版监控工作台 ↗</a></article>
 if(!o)return null
 const b=o.brief,mode=o.authority.mode,activities=o.events.filter((x:any)=>level<0||x.level===level)
 const auto=<article className="auto"><div className="opshead"><h3>AI 自主投资 · 仅模拟</h3>
 <b>{mode==='enabled'?'已启用':mode==='paused'?'已暂停':'已关闭'}</b></div>
 <p>仅新提案有效。暂停或关闭会使 AI 待执行订单失效，人工审批独立保留。</p>
 {mode!=='enabled'&&<button disabled={pending} onClick={()=>action('authority/enabled',{})}>{mode==='paused'?'恢复模拟':'启用自主模拟'}</button>}
 {mode==='enabled'&&<button disabled={pending} onClick={()=>action('authority/paused',{})}>立即暂停</button>}
 {mode!=='closed'&&<button className="soft" disabled={pending} onClick={()=>action('authority/closed',{})}>关闭自动模拟</button>}
 </article>
 const decisions=<article><h3>审议轨迹 · 今日 {o.reviewCount} 项决策 · {o.researchCount} 条研究</h3>
 {o.reviews.length===0&&<p>新版尚无审议记录。历史模型意见仍保留在投委会。</p>}
 {o.reviews.map((r:any)=><details key={r.id}><summary>{date(r.stamp)}　<b>{r.t} · {r.state}</b>　{r.action}　{r.record.check}</summary>
 <p>持股 {r.record.current} → {r.record.target}　预计金额 ¥{money(r.record.amount)}　{r.record.invalidate}</p>{detail(r.record)}</details>)}</article>
 return <div className="ops">
 {o.sources.some((s:any)=>!s.retired&&s.failures>=3)&&<article className="urgent">数据源连续失败　{o.sources.filter((s:any)=>!s.retired&&s.failures>=3).map((s:any)=>s.name+' · '+s.error).join('，')}</article>}
 {o.alerts.length>0&&<article className="urgent"><strong>重大风险 · L4</strong>　{o.alerts.join('　')}</article>}
 {page===0&&<article className="dispatch"><div className="opshead"><strong>{b?b.day+' ｜ 智研资本每日简报'+(b.detail.late?' · 补报':''):'今日工作记录 · 尚未结报'}</strong>
 <button className="soft" onClick={()=>go(8)}>{o.active?'监控运行中':'监控心跳待核'}　市场监测 ↗</button></div>
 <details><summary>{b?.body||o.preview}</summary>
 <small>北京时间 · {b?date(b.start)+' 至 '+date(b.cutoff)+'（不含）':'首份简报将在晚间工作流后归档'}</small>
 {b&&<><p>行情交易日　{Object.entries(b.detail.sessions).map(([k,v]:any)=>k+' '+v.join(' / ')).join('　')||'待核'}</p>
 <p>持仓检查 {b.detail.riskChecks} 轮　异常来源 {b.detail.failures.join('、')||'无已记录异常'}</p>
 {b.detail.important.map((i:any)=><details key={i.id}><summary>{i.title}</summary><Evidence id={i.id}/></details>)}
 {detail(b.detail)}</>}</details>
 {o.days.length>0&&<select value={day} onChange={e=>pickDay(e.target.value)} aria-label="历史简报"><option value="">最新简报</option>{o.days.map((s:string)=><option key={s}>{s}</option>)}</select>}</article>}
 {page===8&&<>
 <article><div className="opshead"><h3>市场监测中心</h3><b>{o.active?'后台心跳正常':'未见近期心跳'}</b></div>
 <p>最近成功 {date(o.lastSuccess)}　·　供应商延时快照，实际延迟未知。监控信号不直接用于成交。</p>
 <div className="levels"><button className={level<0?'':'soft'} onClick={()=>filter(-1)}>当日入库 {o.raw} → {Object.values(o.levels).reduce((x:number,y:any)=>x+y,0) as number}</button>
 {[4,3,2,1,0].map(i=><button className={level===i?'':'soft'} key={i} onClick={()=>filter(i)}>L{i}　{o.levels[i]||0}</button>)}</div>
 <details><summary>数据源 {o.sources.filter((s:any)=>!s.retired).length}　·　{ o.sources.filter((s:any)=>!s.retired&&s.failures).length } 个异常</summary>
 <div className="sourcegrid">{o.sources.map((s:any)=><div key={s.name}><strong>{s.name}</strong>　<b className={!s.retired&&s.failures?'warn':''}>{s.retired?'已停用 · 改用 '+s.successor:s.error|| (s.success?'已响应':'待核')}</b>
 <small>间隔 {s.frequency}s　连续失败 {s.failures}<br/>检查 {date(s.checked)}<br/>成功 {date(s.success)}<br/>下次 {date(s.due)}{s.providerTime&&<><br/>供应商 {s.providerTime}</>}</small></div>)}</div></details>
 <details><summary>任务队列 · 最近 {o.jobs.length} 条</summary>{o.jobs.map((j:any)=><Job key={j.event+j.stage} j={j}/>)}</details>
 <h4>今日入库与未过期重大事件 · 按级别筛选</h4><div className="oplist">{activities.map((e:any)=><Event key={e.id} e={e}/>)}{!activities.length&&<small>当前范围内暂无匹配事件</small>}</div></article>
 <article className="observation"><div className="opshead"><h3>全池分层观察</h3><b>最近五角色 {o.observation.committee} / {o.observation.limit}</b></div>
 <p>{o.observation.codes} 个证券代码、{o.observation.companies} 家公司　·　有效行情 {o.observation.quoted}　·　本地研究 {o.observation.local}　·　待补行情 {o.observation.pending}</p>
 <div className="sector-review">{o.observation.sectors.map((s:any)=><div key={s.name}><strong>{s.name}</strong><small>行情 {s.quoted}/{s.total}</small><b>{s.selected?'五角色 · '+s.selected:'本地持续跟踪'}</b></div>)}</div>
 <small>{o.observation.note}<br/>模拟交易授权池仍为 {o.observation.tradePool.join('、')}。</small></article>
 <article><h3>公司组织架构</h3><div className="orgline">黄彦博 · Founder & CIO　→　AI COO · 规则调度与预算检查</div>
 <div className="sourcegrid org">{o.departments.map((r:any)=><div key={r.code}><div className="opshead"><strong>{r.code}　{r.name}</strong><b>{r.status}</b></div>
 <p>{r.posts.join('　')}</p><small>{r.flow}<br/>{r.task||r.kpi+' '+r.count}<br/>最近成果 {date(r.last)}</small>
 <details className="department-logic"><summary>完整投资逻辑 · {r.postDetails.length} 个岗位</summary><p>{r.principle}</p>
 <small>输入　{r.inputs}</small><ol>{r.steps.map((s:string)=><li key={s}>{s}</li>)}</ol>
 <div className="postlogic">{r.postDetails.map((p:any)=><div key={p.code}><b>{p.code} {p.name}</b><p>{p.rule}</p></div>)}</div>
 <p><b>交付</b>　{r.output}</p><p className="logic-stop"><b>停止与否决</b>　{r.stop}</p></details>
 <details><summary>工具与成本</summary><p>{r.skills}</p>{r.failure}
 {r.calls.length?r.calls.map((x:any)=><p key={x.model}>{x.model} · 有效 {x.ok}/{x.n} · ¥{x.cost}</p>):<p>本月无新版调用记录</p>}</details></div>)}</div></article>
 </>}
 {page===4&&decisions}
 {page===5&&<article><h3>双账风险 · 最近检查</h3>{o.risk?detail(o.risk):'缺少监测记录'}</article>}
 {page===6&&<>{auto}<article><h3>双账组合 · 人民币</h3>{['AI','CIO'].map(k=><details key={k}><summary>{k}　净值 ¥{money(d.paper.books[k].nav)}　现金 ¥{money(d.paper.books[k].cash)}</summary>{detail(d.paper.books[k].positions)}</details>)}</article>{decisions}</>}
 {page===7&&<><article><h3>组织改进中心 · 待创始人复核</h3>{o.ideas.map((x:string)=><p key={x}>{x}</p>)}
 <details><summary>归因与基准 · 双账本</summary>{detail(o.attribution)}</details>
 <details><summary>同口径盈利预测偏差 · {o.errors.length} 条</summary>{detail(o.errors)}</details>
 <details><summary>模型调用与异常 · 最近 {o.calls.length} 次</summary>{detail(o.calls)}</details>
 <h4>投资观点历史</h4><select aria-label="观点公司" value={t} onChange={e=>choose(e.target.value)}>{o.firms.map((s:string)=><option key={s}>{s}</option>)}</select>
 <details><summary>20 日相对强弱 · 时间留出检验（{t}）</summary><p>前 70% 与后 30% 分开统计。信号出现后下一日收盘到再下一日收盘，比较本地指数。未扣费，不能用于下单。</p>{detail(o.validation?.[t]||'缺可比样本')}</details>
 {thesis.map((x:any)=><details key={x.version}><summary>{date(x.stamp)}　{x.data.view}　{x.data.hypothesis}</summary>{detail(x.data)}</details>)}</article>{decisions}</>}
 </div>
}
