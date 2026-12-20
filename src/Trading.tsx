import React from 'react'
import {useI18n} from './i18n'
import './trading.css'

const money=(v:any)=>v==null||!Number.isFinite(v)?'—':v.toLocaleString('zh-CN',{maximumFractionDigits:2})
const account=(k:string,lang:string)=>k==='AI'?(lang==='zh'?'AI 自主模拟':'AI Autonomous Paper'):(lang==='zh'?'CIO 人工审批模拟':'CIO-approved Paper')
export function TradingGuide(){
 const {lang}=useI18n(),zh=lang==='zh'
 return <article className="trade-guide"><div className="trade-guidehead"><div><h3>{zh?'先分清三条操作路径':'Three Separate Workflows'}</h3><p>{zh?'这里产生的所有订单和成交均为纸面模拟。AI 研究与人工审批留下记录，真实投资始终由你在自己的券商账户决定。':'All orders and fills here are simulated. AI research and human approvals leave an audit trail. Live investment decisions remain with you and your own brokerage account.'}</p></div><b>{zh?'无真实资金接口':'No Live-money Connection'}</b></div>
 <div className="trade-paths">
 <div><span>{zh?'AI 模拟':'AI Paper'}</span><h4>{zh?'提案到自动演练':'Proposal to Automated Paper Trade'}</h4><ol><li>{zh?'五角色审议及独立风控签核':'Five-role review and independent risk approval'}</li><li>{zh?'启用 AI 自主模拟，等待下一有效开盘':'Enable AI paper trading and wait for the next valid open'}</li><li>{zh?'在 AI 账本显示成交、失效或阻断':'View fills, expiry, or blocks in the AI ledger'}</li></ol></div>
 <div><span>{zh?'CIO 模拟':'CIO Paper'}</span><h4>{zh?'人工审批后演练':'Paper Trade After Human Approval'}</h4><ol><li>{zh?'在下方待审批提案核对证据与股数':'Review evidence and quantity in pending proposals below'}</li><li>{zh?'批准、同向缩量或拒绝':'Approve, reduce in the same direction, or decline'}</li><li>{zh?'在 CIO 账本独立等待开盘并记账':'Wait for execution and booking in the separate CIO ledger'}</li></ol></div>
 <div><span>{zh?'真实投资':'Live Investment'}</span><h4>{zh?'另行前往持牌券商':'Use a Licensed Broker Separately'}</h4><ol><li>{zh?'独立核实财报、估值、仓位和自身风险承受能力':'Independently verify filings, valuation, position size, and your risk capacity'}</li><li>{zh?'确认市场权限、代码、币种、整手、费用与汇率':'Confirm market access, ticker, currency, board lot, fees, and FX'}</li><li>{zh?'登录自己的券商账户人工下单，并核对真实成交回单':'Place the order manually in your brokerage account and verify the live confirmation'}</li></ol></div>
 </div>
 <p className="real-money-note">{zh?'真实成交不会自动进入双账。本系统不接收券商密码，也不把“确认模拟交易”作为真实买入指令。':'Live fills do not synchronize into the dual ledger. The system does not accept brokerage passwords or treat a paper-trading confirmation as a live order.'}</p>
 <details className="launch-compliance"><summary>{zh?'正式向公众推出前的合规门槛':'Compliance Requirements Before Public Launch'}</summary>
 <p>{zh?'公开或收费提供具体买卖建议，需要先确认投顾及荐股软件相关要求、投资者适当性、合理依据、风险提示和留痕。代客理财、收益分成、募集资金和真实自动下单属于另外的持牌或监管场景。':'Public or paid security-specific recommendations require review of advisory and stock-recommendation software rules, investor suitability, supporting evidence, risk disclosure, and recordkeeping. Discretionary management, performance fees, fundraising, and live automated orders are separate licensed or regulated activities.'}</p>
 <ul><li>{zh?'合成、回测和模拟收益不得宣传成真实业绩，不得暗示保本或确定收益。':'Synthetic, backtested, and paper returns must not be presented as live performance or imply guaranteed principal or returns.'}</li><li>{zh?'行情与公告商用再分发需取得相应授权；账户和风险测评数据按最小必要原则处理。':'Commercial redistribution of quotes and filings requires appropriate rights; account and risk-assessment data must be limited to what is necessary.'}</li><li>{zh?'公众 AI 服务需核查内容标识、算法备案、安全评估、投诉和数据出境要求。':'Public AI services require review of content labeling, algorithm filing, security assessment, complaints, and cross-border data rules.'}</li></ul>
 <p className="compliance-links"><a href="https://www.csrc.gov.cn/zhejiang/c103952/c7675686/content.shtml" target="_blank" rel="noreferrer">{zh?'证监监管实例':'CSRC Enforcement Example'}</a><a href="https://www.cac.gov.cn/2025-03/14/c_1743654684782215.htm" target="_blank" rel="noreferrer">{zh?'AI 内容标识办法':'AI Content Labeling Rules'}</a><a href="https://www.csrc.gov.cn/csrc/c101954/c7480579/content.shtml" target="_blank" rel="noreferrer">{zh?'程序化交易规定':'Algorithmic Trading Rules'}</a></p>
 </details></article>
}
function OrderStatus({name,record}:any){
 const {lang,t}=useI18n(),zh=lang==='zh'
 const note=record.message||(zh?({待开盘:'等待有效开盘撮合',待审批:'等待创始人处理',未授权失效:'自主模拟未启用或授权代次不符',未回复失效:'审批截止前未处理',拒绝:'创始人拒绝本次模拟提案',已成交:'纸面账本已记账'} as any):({待开盘:'Waiting for a valid opening auction',待审批:'Waiting for founder approval',未授权失效:'Autonomous paper trading disabled or authority epoch mismatch',未回复失效:'Not handled before the approval deadline',拒绝:'Founder declined this paper proposal',已成交:'Recorded in the paper ledger'} as any))[record.status]||(zh?'状态已留痕，未生成真实委托':'Status recorded; no live order was generated')
 return <div className="order-account"><small>{account(name,lang)}</small><b>{t(record.status)}</b><p>{t(note)}</p>{record.price&&<small>{zh?'成交原币价':'Execution price'} {record.price} · {t('汇率')} {record.fx}</small>}</div>
}
export function OrderCard({o,names,pending,action}:any){
 const {lang,t}=useI18n(),zh=lang==='zh'
 const direction=o.qty>0?1:-1,lot=o.t==='300308'?100:o.t==='00981'?500:1
 return <article className="order-card"><div className="order-title"><div><small>{zh?'AI 投委会提案':'AI Committee Proposal'} · {t(o.sleeve)}</small><h3>{t(names[o.t])} · {zh?'模拟':'Paper '}{t(direction>0?'买入':'卖出')} {Math.abs(o.qty)} {t('股')}</h3></div><b>{o.t}</b></div>
 <p>{t(o.reason)}</p><div className="order-times"><span>{zh?'提出':'Created'} {o.created.slice(0,19).replace('T',' ')}</span><span>{zh?'审批截止':'Approval deadline'} {o.due.slice(0,19).replace('T',' ')}</span><span>{t('快照')} {o.source.slice(0,10)}</span></div>
 <div className="order-accounts">{['AI','CIO'].map(k=><OrderStatus key={k} name={k} record={o[k]}/>)}</div>
 {o.CIO.status=='待审批'&&<form className="approval-form" onSubmit={e=>{e.preventDefault();const input=Number(new FormData(e.currentTarget).get('qty'));const qty=input*direction;action('paper/approve',{id:o.id,qty,action:qty==o.qty?'批准':'修改'})}}>
 <label>{zh?'本次模拟'+(direction>0?'买入':'卖出')+'股数':'Paper '+(direction>0?'buy':'sell')+' quantity'}<input aria-label={zh?'审批股数':'Approval quantity'} type="number" name="qty" defaultValue={Math.abs(o.qty)} min={lot} step={lot} required/></label>
 <div><button disabled={pending}>{zh?'批准模拟'+(direction>0?'买入':'卖出'):'Approve Paper '+(direction>0?'Buy':'Sell')}</button><button disabled={pending} className="soft" type="button" onClick={()=>action('paper/approve',{id:o.id,qty:0,action:'拒绝'})}>{zh?'拒绝提案':'Decline Proposal'}</button></div>
 <small>{zh?'输入正数，只能同方向缩量。300308 每手 100 股，00981 每手 500 股，NVDA 为 1 股；控制器会再次校验。':'Enter a positive quantity; reductions must retain the original direction. Board lots: 300308 = 100 shares, 00981 = 500 shares, NVDA = 1 share. The controller validates the order again.'}</small>
 </form>}</article>
}
export function FillLedger({books,names}:any){
 const {lang,t}=useI18n(),zh=lang==='zh'
 const fills=['AI','CIO'].flatMap(k=>(books[k].fills||[]).map((x:any)=>({...x,account:k})))
 return <article className="fill-ledger"><h3>{zh?'模拟成交流水':'Paper Fill Ledger'}</h3>{fills.length?<div className="scroll"><table><thead><tr>{['账户','时间','证券','方向','数量','原币成交价','汇率','成本（人民币）'].map(x=><th key={x}>{t(x)}</th>)}</tr></thead><tbody>{fills.map((x:any)=><tr key={x.account+x.id}><td>{account(x.account,lang)}</td><td>{t(x.time)}</td><td>{t(names[x.t])}<small>{x.t}</small></td><td>{t(x.qty>0?'买入':'卖出')}</td><td>{Math.abs(x.qty)} {t('股')}</td><td>{x.price}</td><td>{x.fx}</td><td>¥ {money(x.cost)}</td></tr>)}</tbody></table></div>:<p>{zh?'尚无模拟成交。只有符合签核、权限、风险及下一有效开盘条件的提案才会进入流水。':'No paper fills yet. Only proposals that satisfy approval, authority, risk, and next-valid-open requirements enter the ledger.'}</p>}</article>
}
