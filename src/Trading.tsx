import React from 'react'
import './trading.css'

const money=(v:any)=>v==null||!Number.isFinite(v)?'—':v.toLocaleString('zh-CN',{maximumFractionDigits:2})
const account=(k:string)=>k==='AI'?'AI 自主模拟':'CIO 人工审批模拟'
export function TradingGuide(){
 return <article className="trade-guide"><div className="trade-guidehead"><div><h3>先分清三条操作路径</h3><p>这里产生的所有订单和成交均为纸面模拟。AI 研究与人工审批留下记录，真实投资始终由你在自己的券商账户决定。</p></div><b>无真实资金接口</b></div>
 <div className="trade-paths">
 <div><span>AI 模拟</span><h4>提案到自动演练</h4><ol><li>五角色审议及独立风控签核</li><li>启用 AI 自主模拟，等待下一有效开盘</li><li>在 AI 账本显示成交、失效或阻断</li></ol></div>
 <div><span>CIO 模拟</span><h4>人工审批后演练</h4><ol><li>在下方待审批提案核对证据与股数</li><li>批准、同向缩量或拒绝</li><li>在 CIO 账本独立等待开盘并记账</li></ol></div>
 <div><span>真实投资</span><h4>另行前往持牌券商</h4><ol><li>独立核实财报、估值、仓位和自身风险承受能力</li><li>确认市场权限、代码、币种、整手、费用与汇率</li><li>登录自己的券商账户人工下单，并核对真实成交回单</li></ol></div>
 </div>
 <p className="real-money-note">真实成交不会自动进入双账。本系统不接收券商密码，也不把“确认模拟交易”作为真实买入指令。</p>
 <details className="launch-compliance"><summary>正式向公众推出前的合规门槛</summary>
 <p>公开或收费提供具体买卖建议，需要先确认投顾及荐股软件相关要求、投资者适当性、合理依据、风险提示和留痕。代客理财、收益分成、募集资金和真实自动下单属于另外的持牌或监管场景。</p>
 <ul><li>合成、回测和模拟收益不得宣传成真实业绩，不得暗示保本或确定收益。</li><li>行情与公告商用再分发需取得相应授权；账户和风险测评数据按最小必要原则处理。</li><li>公众 AI 服务需核查内容标识、算法备案、安全评估、投诉和数据出境要求。</li></ul>
 <p className="compliance-links"><a href="https://www.csrc.gov.cn/zhejiang/c103952/c7675686/content.shtml" target="_blank" rel="noreferrer">证监监管实例</a><a href="https://www.cac.gov.cn/2025-03/14/c_1743654684782215.htm" target="_blank" rel="noreferrer">AI 内容标识办法</a><a href="https://www.csrc.gov.cn/csrc/c101954/c7480579/content.shtml" target="_blank" rel="noreferrer">程序化交易规定</a></p>
 </details></article>
}
function OrderStatus({name,record}:any){
 const note=record.message||({待开盘:'等待有效开盘撮合',待审批:'等待创始人处理',未授权失效:'自主模拟未启用或授权代次不符',未回复失效:'审批截止前未处理',拒绝:'创始人拒绝本次模拟提案',已成交:'纸面账本已记账'} as any)[record.status]||'状态已留痕，未生成真实委托'
 return <div className="order-account"><small>{account(name)}</small><b>{record.status}</b><p>{note}</p>{record.price&&<small>成交原币价 {record.price} · 汇率 {record.fx}</small>}</div>
}
export function OrderCard({o,names,pending,action}:any){
 const direction=o.qty>0?1:-1,lot=o.t==='300308'?100:o.t==='00981'?500:1
 return <article className="order-card"><div className="order-title"><div><small>AI 投委会提案 · {o.sleeve}仓</small><h3>{names[o.t]} · 模拟{direction>0?'买入':'卖出'} {Math.abs(o.qty)} 股</h3></div><b>{o.t}</b></div>
 <p>{o.reason}</p><div className="order-times"><span>提出 {o.created.slice(0,19).replace('T',' ')}</span><span>审批截止 {o.due.slice(0,19).replace('T',' ')}</span><span>快照 {o.source.slice(0,10)}</span></div>
 <div className="order-accounts">{['AI','CIO'].map(k=><OrderStatus key={k} name={k} record={o[k]}/>)}</div>
 {o.CIO.status=='待审批'&&<form className="approval-form" onSubmit={e=>{e.preventDefault();const input=Number(new FormData(e.currentTarget).get('qty'));const qty=input*direction;action('paper/approve',{id:o.id,qty,action:qty==o.qty?'批准':'修改'})}}>
 <label>本次模拟{direction>0?'买入':'卖出'}股数<input aria-label="审批股数" type="number" name="qty" defaultValue={Math.abs(o.qty)} min={lot} step={lot} required/></label>
 <div><button disabled={pending}>批准模拟{direction>0?'买入':'卖出'}</button><button disabled={pending} className="soft" type="button" onClick={()=>action('paper/approve',{id:o.id,qty:0,action:'拒绝'})}>拒绝提案</button></div>
 <small>输入正数，只能同方向缩量。300308 每手 100 股，00981 每手 500 股，NVDA 为 1 股；控制器会再次校验。</small>
 </form>}</article>
}
export function FillLedger({books,names}:any){
 const fills=['AI','CIO'].flatMap(k=>(books[k].fills||[]).map((x:any)=>({...x,account:k})))
 return <article className="fill-ledger"><h3>模拟成交流水</h3>{fills.length?<div className="scroll"><table><thead><tr>{['账户','时间','证券','方向','数量','原币成交价','汇率','成本（人民币）'].map(x=><th key={x}>{x}</th>)}</tr></thead><tbody>{fills.map((x:any)=><tr key={x.account+x.id}><td>{account(x.account)}</td><td>{x.time}</td><td>{names[x.t]}<small>{x.t}</small></td><td>{x.qty>0?'买入':'卖出'}</td><td>{Math.abs(x.qty)} 股</td><td>{x.price}</td><td>{x.fx}</td><td>¥ {money(x.cost)}</td></tr>)}</tbody></table></div>:<p>尚无模拟成交。只有符合签核、权限、风险及下一有效开盘条件的提案才会进入流水。</p>}</article>
}
