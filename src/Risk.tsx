import React from 'react'
import './risk.css'

const money=(v:any)=>v==null||!Number.isFinite(v)?'—':(Math.abs(v)<.005?0:v).toLocaleString('zh-CN',{maximumFractionDigits:2})
const percent=(v:any)=>v==null||!Number.isFinite(v)?'—':(100*v).toFixed(2)+'%'
const maximum=(values:any,nav:any)=>{
 const nums=Object.values(values||{}).filter((v:any)=>Number.isFinite(v)) as number[]
 return !nav?null:nums.length?Math.max(...nums)/nav:0
}
function RiskRow({label,value,limit,kind='max'}:any){
 const missing=value==null||!Number.isFinite(value)
 const breached=!missing&&(kind==='min'?value<limit:value>limit)
 const state=missing?'待核':breached?'越限':'范围内'
 return <tr className={breached?'risk-breach':missing?'risk-missing':''}><td>{label}</td><td>{percent(value)}</td><td>{kind==='min'?'≥':'≤'} {percent(limit)}</td><td><span className="risk-state">{state}</span></td></tr>
}
function Drawdown({value}:any){
 const missing=value==null||!Number.isFinite(value)
 const state=missing?'待核':value>=.2?'强制复核':value>=.12?'预警':'范围内'
 return <tr className={value>=.12?'risk-breach':missing?'risk-missing':''}><td>净值回撤</td><td>{percent(value)}</td><td>12% 预警<br/>20% 复核</td><td><span className="risk-state">{state}</span></td></tr>
}
function Exposure({title,values,nav,names}:any){
 const rows=Object.entries(values||{}).sort((a:any,b:any)=>b[1]-a[1])
 return <details className="risk-exposure"><summary>{title} · {rows.length} 项</summary>
 {rows.length?<table><thead><tr><th>名称</th><th>市值（人民币）</th><th>净值占比</th></tr></thead><tbody>{rows.map(([k,v]:any)=><tr key={k}><td>{names[k]||k}<small>{k}</small></td><td>{money(v)}</td><td>{percent(nav?v/nav:null)}</td></tr>)}</tbody></table>:<p>当前没有持仓敞口。</p>}</details>
}
function Book({name,current,observed,names}:any){
 const nav=observed?.nav??current.nav
 const stocks=observed?.stocks||Object.fromEntries(Object.entries(current.positions||{}).map(([t,p]:any)=>[t,p.value]))
 const sectors=observed?.sectors||Object.entries(current.positions||{}).reduce((a:any,[_,p]:any)=>{a[p.sector]=(a[p.sector]||0)+p.value;return a},{})
 const cash=observed?.cash??(nav?current.cash/nav:null)
 const drawdown=observed?.drawdown??current.drawdown
 const issues=observed?.issues||[]
 const stress=observed?.stress??current.stress
 const fxStress=observed?.fxStress
 return <div className="risk-book">
 <div className="risk-bookhead"><div><small>{name==='AI'?'AI 自主模拟账户':'CIO 人工审批模拟账户'}</small><h3>{name} · 人民币净值</h3></div><b>¥ {money(nav)}</b></div>
 <table className="risk-limits"><thead><tr><th>指标</th><th>当前</th><th>限制</th><th>判断</th></tr></thead><tbody>
 <RiskRow label="现金比例" value={cash} limit={.1} kind="min"/>
 <RiskRow label="最大单股" value={maximum(stocks,nav)} limit={.15}/>
 <RiskRow label="最大行业" value={maximum(sectors,nav)} limit={.35}/>
 <Drawdown value={drawdown}/>
 </tbody></table>
 <div className={issues.length?'risk-issues risk-breach':'risk-issues'}><b>{issues.length?'需要处理':'已计算指标未发现越限'}</b>{issues.length?<ul>{issues.map((x:string)=><li key={x}>{x}</li>)}</ul>:<p>核心仓上限 63%，卫星仓上限 27%；完整结果仍以控制器和独立风控为准。</p>}</div>
 <div className="risk-scenarios"><div><small>全部持仓下跌 20%</small><b>¥ {money(stress)}</b></div><div><small>外币持仓贬值 5%</small><b>¥ {money(fxStress)}</b></div></div>
 <Exposure title="单股敞口" values={stocks} nav={nav} names={names}/>
 <Exposure title="行业敞口" values={sectors} nav={nav} names={{}}/>
 </div>
}
export function RiskPanel({books,risk,names,synthetic=false}:any){
 return <article className="risk-console"><div className="risk-title"><div><h3>双账风险对照</h3><p>同一口径检查现金、集中度与回撤。压力损失为负值，两种情景分别观察，不能相加或视为最大损失。</p></div><small>{synthetic?'合成账本 · 32 期演练':'最近检查 '+(risk?.at?.slice(0,19).replace('T',' ')||'待核')}</small></div>
 <div className="risk-books">{['AI','CIO'].map(k=><Book key={k} name={k} current={books[k]} observed={risk?.books?.[k]} names={names}/>)}</div>
 <p className="risk-note">缺行情、汇率或财务证据时显示“待核”，不能按零风险理解。本页为模拟组合监测，不连接真实券商账户。</p>
 {risk&&<details className="risk-raw"><summary>查看风险计算原始字段</summary><pre>{JSON.stringify(risk,null,2)}</pre></details>}
 </article>
}
