import React from 'react'
import {useI18n} from './i18n'
import './risk.css'

const money=(v:any)=>v==null||!Number.isFinite(v)?'—':(Math.abs(v)<.005?0:v).toLocaleString('zh-CN',{maximumFractionDigits:2})
const percent=(v:any)=>v==null||!Number.isFinite(v)?'—':(100*v).toFixed(2)+'%'
const maximum=(values:any,nav:any)=>{
 const nums=Object.values(values||{}).filter((v:any)=>Number.isFinite(v)) as number[]
 return !nav?null:nums.length?Math.max(...nums)/nav:0
}
function RiskRow({label,value,limit,kind='max'}:any){
 const {t}=useI18n()
 const missing=value==null||!Number.isFinite(value)
 const breached=!missing&&(kind==='min'?value<limit:value>limit)
 const state=missing?'待核':breached?'越限':'范围内'
 return <tr className={breached?'risk-breach':missing?'risk-missing':''}><td>{label}</td><td>{percent(value)}</td><td>{kind==='min'?'≥':'≤'} {percent(limit)}</td><td><span className="risk-state">{t(state)}</span></td></tr>
}
function Drawdown({value}:any){
 const {lang,t}=useI18n()
 const missing=value==null||!Number.isFinite(value)
 const state=missing?'待核':value>=.2?'强制复核':value>=.12?'预警':'范围内'
 return <tr className={value>=.12?'risk-breach':missing?'risk-missing':''}><td>{lang==='zh'?'净值回撤':'NAV Drawdown'}</td><td>{percent(value)}</td><td>12% {t('预警')}<br/>20% {lang==='zh'?'复核':'Review'}</td><td><span className="risk-state">{t(state)}</span></td></tr>
}
function Exposure({title,values,nav,names}:any){
 const {lang,t}=useI18n()
 const rows=Object.entries(values||{}).sort((a:any,b:any)=>b[1]-a[1])
 return <details className="risk-exposure"><summary>{title} · {rows.length} {lang==='zh'?'项':'items'}</summary>
 {rows.length?<table><thead><tr><th>{lang==='zh'?'名称':'Name'}</th><th>{lang==='zh'?'市值（人民币）':'Market Value (RMB)'}</th><th>{lang==='zh'?'净值占比':'% of NAV'}</th></tr></thead><tbody>{rows.map(([k,v]:any)=><tr key={k}><td>{t(names[k]||k)}<small>{k}</small></td><td>{money(v)}</td><td>{percent(nav?v/nav:null)}</td></tr>)}</tbody></table>:<p>{lang==='zh'?'当前没有持仓敞口。':'No current position exposure.'}</p>}</details>
}
function Book({name,current,observed,names}:any){
 const {lang,t}=useI18n()
 const nav=observed?.nav??current.nav
 const stocks=observed?.stocks||Object.fromEntries(Object.entries(current.positions||{}).map(([t,p]:any)=>[t,p.value]))
 const sectors=observed?.sectors||Object.entries(current.positions||{}).reduce((a:any,[_,p]:any)=>{a[p.sector]=(a[p.sector]||0)+p.value;return a},{})
 const cash=observed?.cash??(nav?current.cash/nav:null)
 const drawdown=observed?.drawdown??current.drawdown
 const issues=observed?.issues||[]
 const stress=observed?.stress??current.stress
 const fxStress=observed?.fxStress
 return <div className="risk-book">
 <div className="risk-bookhead"><div><small>{name==='AI'?(lang==='zh'?'AI 自主模拟账户':'AI Autonomous Paper Account'):(lang==='zh'?'CIO 人工审批模拟账户':'CIO-approved Paper Account')}</small><h3>{name} · {lang==='zh'?'人民币净值':'NAV in RMB'}</h3></div><b>¥ {money(nav)}</b></div>
 <table className="risk-limits"><thead><tr><th>{lang==='zh'?'指标':'Metric'}</th><th>{lang==='zh'?'当前':'Current'}</th><th>{lang==='zh'?'限制':'Limit'}</th><th>{lang==='zh'?'判断':'Result'}</th></tr></thead><tbody>
 <RiskRow label={lang==='zh'?'现金比例':'Cash Ratio'} value={cash} limit={.1} kind="min"/>
 <RiskRow label={lang==='zh'?'最大单股':'Largest Position'} value={maximum(stocks,nav)} limit={.15}/>
 <RiskRow label={lang==='zh'?'最大行业':'Largest Sector'} value={maximum(sectors,nav)} limit={.35}/>
 <Drawdown value={drawdown}/>
 </tbody></table>
 <div className={issues.length?'risk-issues risk-breach':'risk-issues'}><b>{issues.length?(lang==='zh'?'需要处理':'Action Required'):(lang==='zh'?'已计算指标未发现越限':'No breach in calculated metrics')}</b>{issues.length?<ul>{issues.map((x:string)=><li key={x}>{t(x)}</li>)}</ul>:<p>{lang==='zh'?'核心仓上限 63%，卫星仓上限 27%；完整结果仍以控制器和独立风控为准。':'Core sleeve limit 63%; satellite sleeve limit 27%. The controller and independent risk review govern the complete result.'}</p>}</div>
 <div className="risk-scenarios"><div><small>{lang==='zh'?'全部持仓下跌 20%':'All Positions Down 20%'}</small><b>¥ {money(stress)}</b></div><div><small>{lang==='zh'?'外币持仓贬值 5%':'Foreign-currency Positions Down 5%'}</small><b>¥ {money(fxStress)}</b></div></div>
 <Exposure title={lang==='zh'?'单股敞口':'Position Exposure'} values={stocks} nav={nav} names={names}/>
 <Exposure title={lang==='zh'?'行业敞口':'Sector Exposure'} values={sectors} nav={nav} names={{}}/>
 </div>
}
export function RiskPanel({books,risk,names,synthetic=false}:any){
 const {lang,t}=useI18n()
 return <article className="risk-console"><div className="risk-title"><div><h3>{lang==='zh'?'双账风险对照':'Dual-account Risk Comparison'}</h3><p>{lang==='zh'?'同一口径检查现金、集中度与回撤。压力损失为负值，两种情景分别观察，不能相加或视为最大损失。':'Cash, concentration, and drawdown use the same basis. Stress losses are negative. The scenarios are separate and cannot be added or treated as a maximum loss.'}</p></div><small>{synthetic?(lang==='zh'?'合成账本 · 32 期演练':'Synthetic Ledger · 32-period Test'):(lang==='zh'?'最近检查 ':'Last check ')+(risk?.at?.slice(0,19).replace('T',' ')||t('待核'))}</small></div>
 <div className="risk-books">{['AI','CIO'].map(k=><Book key={k} name={k} current={books[k]} observed={risk?.books?.[k]} names={names}/>)}</div>
 <p className="risk-note">{lang==='zh'?'缺行情、汇率或财务证据时显示“待核”，不能按零风险理解。本页为模拟组合监测，不连接真实券商账户。':'Unverified means a quote, FX rate, or financial input is missing; it does not mean zero risk. This page monitors paper portfolios and does not connect to a live brokerage account.'}</p>
 {risk&&<details className="risk-raw"><summary>{lang==='zh'?'查看风险计算原始字段':'View Raw Risk Fields'}</summary><pre>{JSON.stringify(risk,null,2)}</pre></details>}
 </article>
}
