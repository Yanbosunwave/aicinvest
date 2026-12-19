import {Price,PriceTrace,quoteDate} from './Quote'
import {Field,Icon} from './Terminal'
import React,{useState} from 'react'

const markets={A:'A 股',HK:'港股',US:'美股'}
const cash={A:'¥',HK:'HK$',US:'US$'}
const roles=['行业研究员','公司分析师','反方审查员','投资委员会','独立风险审查']
const tone=(x:number)=>x>0?'up':x<0?'down':''
const pct=(x:number)=>Number.isFinite(x)?(x>0?'+':'')+x.toFixed(2)+'%':'—'
const median=(xs:number[])=>{
 const a=[...xs].sort((x,y)=>x-y),m=Math.floor(a.length/2)
 return a.length?(a[m]+a[Math.floor((a.length-1)/2)])/2:NaN
}
function day(r:any){
 if(r.session)return r.session
 if(!r.epoch)return ''
 return new Intl.DateTimeFormat('sv-SE',{timeZone:r.m=='US'?'America/New_York':'Asia/Shanghai'}).format(new Date(r.epoch*1000))
}
export function current(snapshot:any){
 const dates=new Map<string,string>()
 for(const r of snapshot.rows)if(day(r)>(dates.get(r.m)||''))dates.set(r.m,day(r))
 const fresh=snapshot.rows.filter((r:any)=>snapshot.mode=='demo'||(r.t!=='301398'&&day(r)&&day(r)==dates.get(r.m)))
 const bases=Object.fromEntries(Object.keys(markets).map(m=>[m,median(fresh.filter((r:any)=>r.m==m).map((r:any)=>r.ch))]))
 return fresh.map((r:any)=>({...r,relative:+(r.ch-bases[r.m]).toFixed(2)}))
   .sort((a:any,b:any)=>Math.abs(b.relative)+Math.min(b.vol||0,5)-Math.abs(a.relative)-Math.min(a.vol||0,5))
}
export function reviewStatus(d:any){
 const snap=d.data
 if(!snap)return '还没有可引用的研究记录。'
 const notes=snap.companies.map((c:any)=>{
  const missing=roles.filter(role=>!c.voices.some((r:any)=>r.role===role))
  const decision=vote(c)
  const absent=missing.length?'缺少'+missing.join('、')+'的有效意见。':decision.title+'。'+(decision.reason||'')
  return d.names[c.t]+'　'+absent+'\n下一步：'+c.check
 })
 return [snap.snap.at+' · '+snap.hash.slice(0,12),...notes].join('\n\n')
}
function parse(v:any){
 if(!v)return null
 try {return JSON.parse(v.text)} catch{return null}
}
function concise(text:string){
 return (text||'').replace(/[*#`]/g,'').replace(/\n+/g,' ').trim()
}
function vote(c:any){
 const v=parse(c.voices.find((x:any)=>x.role==roles[3]))
 const risk=parse(c.voices.find((x:any)=>x.role==roles[4]))
 const title=v?.ticker===c.t?({BUY:'建议建仓',ADD:'建议加仓',SELL:'建议清仓',REDUCE:'建议减仓',HOLD:'维持仓位',WATCH:'继续观察',AVOID:'回避',DEFER:'证据不足'} as any)[v?.action]:null
 return {title:title||'尚未形成决议',reason:v?.reason,risk:risk?.reason,approved:risk?.approved}
}

function Spark({series,t,m}:any){
 if(!series?.length)return null
 return <PriceTrace mini code={t} market={m} a={series.map((q:any)=>[q.day||quoteDate({...q,m,epoch:q.ts}),q.p])}/>
}

export function Briefing({d,rows,books,go,inspect,find}:any){
 const {companies,snap,research}=d.data, pending=d.paper?.orders.filter((o:any)=>o.CIO.status=='待审批')||[]
 const carried=['quotes_only','unconfigured'].includes(research?.state)
 const demo=snap.mode=='demo', positions=Object.keys(books.CIO.positions)
 const awaiting=demo?[]:pending
 const incomplete=companies.filter((c:any)=>c.voices.length<5)
 const all=companies.reduce((n:number,c:any)=>n+c.voices.length,0)
 const excluded=snap.rows.length-rows.length+snap.coverage.reduce((n:number,v:any)=>n+(v.excluded||0),0)
 const ranked=d.sectors.map((s:string)=>{
   const members=rows.filter((r:any)=>r.s==s),value=median(members.map((r:any)=>r.ch))
   return {s,members,value}
 }).sort((a:any,b:any)=>(b.value||0)-(a.value||0))
 const top=ranked.find((g:any)=>g.members.length>=3)
 const strongest=rows.find((r:any)=>r.pool=='观察'||r.pool=='池外')
 const selected=positions.map(t=>rows.find((r:any)=>r.t==t)).filter(Boolean).sort((a:any,b:any)=>Math.abs(b.ch)-Math.abs(a.ch))
 const [tab,select]=useState('全部')
 const watch=rows.filter((r:any)=>tab=='全部'||(tab=='授权'?['授权','深研'].includes(r.pool):['观察','池外'].includes(r.pool))).slice(0,6)
 return <div className="brief">
 <article className="mandate">
 <div className="opening"><Field/><div className="judgement"><span><Icon name="pulse"/>{demo?'合成演练':d.busy?'本轮研究进行中 · 上次记录':carried?(research.state=='quotes_only'?'仅行情更新 · 最近有效研究':'未配置模型 · 最近有效研究'):'本次投资简报'}</span>
 <h2>{demo?'查看模拟提案':awaiting.length?awaiting.length+' 份提案待审批':carried?'本轮未发起新审议':incomplete.length?'审议尚未完成，暂无待批提案':'本轮没有待批提案'}</h2>
 <p>{awaiting.length?'最近截止时间 '+awaiting.map((x:any)=>x.due).sort()[0].slice(0,16).replace('T',' '):demo?'在模拟交易页比较不同决策对两个账户的影响。':carried?
 '行情、净值、风险与合规旧订单已更新；展示的是 '+(research.previousAt||'此前')+' 的研究，不作为本轮签核。':
 incomplete.length?'已收回 '+all+' / '+(companies.length*5)+' 份意见。'+incomplete.map((c:any)=>d.names[c.t]).join('、')+' 仍缺少完整签核。':'请核对投委会结论与风控意见，已有订单的状态见模拟交易。'}</p>
 <button onClick={()=>go(awaiting.length||demo?6:4)}>{awaiting.length||demo?'处理模拟提案':'查看投委会记录'}　›</button></div>
 <div className="account"><span><Icon name="bars" size={15}/>人机协作账户 · 模拟净值</span><h2>¥ {books.CIO.nav.toLocaleString('zh-CN',{maximumFractionDigits:2})}</h2>
 <p>现金 {(books.CIO.cash/books.CIO.nav*100).toFixed(1)}%　持仓 {positions.length} 家　回撤 {(100*books.CIO.drawdown).toFixed(2)}%</p>
 <button onClick={()=>go(5)}>{!positions.length?'空仓，暂无股票风险敞口':selected.length?'持仓异动　'+selected[0].n+' '+pct(selected[0].ch):'持仓报价待更新'}　›</button></div></div>
 <div className="breadth">{Object.entries(markets).map(([m,name])=>{
 const set=rows.filter((r:any)=>r.m==m),up=set.filter((r:any)=>r.ch>0).length,down=set.filter((r:any)=>r.ch<0).length,mid=median(set.map((r:any)=>r.ch))
 return <button key={m} onClick={()=>find('',m)}><b><code>{m=='A'?'CN':m}</code>{name}</b> <small>{set.length} 家　{set.length?day(set[0]).slice(5):''}</small>
 <div><em className={tone(mid)}>{pct(mid)}</em><small>样本中位数</small></div>
 <div className="bar"><i style={{width:100*up/(set.length||1)+'%'}}/><i style={{width:100*down/(set.length||1)+'%'}}/></div>
 <small>{up} 涨　{set.length-up-down} 平　{down} 跌</small></button>})}</div>
 </article>
 <div className="caption">{demo?'合成测试数据':rows.length+' 条同市场最近交易日样本 · '+excluded+' 条较早或无效行情已剔除 · 非全市场数据，盘中价格可能变化'}</div>
 <div className="focusrow"><article><h3><Icon name="building"/>重点公司　<small>选取一家公司查看审议</small></h3>
 {companies.map((c:any)=>{
 const r=rows.find((x:any)=>x.t==c.t),v=vote(c)
 return <button className="focusitem" key={c.t} onClick={()=>inspect(c.t)}>
 <div><b>{d.names[c.t]}</b> <small>{c.t}</small><span>{c.scope=='observation'?'观察池 · ':''}{v.title}　{c.voices.length}/5</span><div className="steps">{roles.map(role=><i key={role} title={role} className={c.voices.some((v:any)=>v.role==role)?'complete':''}/>)}</div></div>
 <div><Spark t={c.t} m={r?.m} series={snap.bars?.[c.t]||r?.series}/><em className={tone(r?.ch)}>{r?pct(r.ch):'报价待更新'}</em></div>
 <p>{concise(v.reason||c.voices.find((x:any)=>x.role===roles[0])?.text||c.question).split('。')[0].replace(/[。？?]$/,'')}{c.voices.length?'。':'？'}</p>
 </button>})}</article>
 <article className="rotation"><h3><Icon name="network"/>板块温度　<small>涨跌幅中位数</small></h3>
 {ranked.map(({s,value,members}:any)=><button key={s} onClick={()=>find(s,'')}><span>{s}</span><small>{members.length}</small><div className="track"><i className={tone(value)} style={{width:Math.min(50,Math.abs(value||0)/Math.max(1,...ranked.map((g:any)=>Math.abs(g.value||0)))*50)+'%'}}/></div><b className={tone(value)}>{pct(value)}</b></button>)}
 <p>{top&&top.s+' 样本中位数居前，'+top.members.filter((m:any)=>m.ch>0).length+' / '+top.members.length+' 家上涨。'}{strongest&&'观察池优先核查 '+strongest.n+'，相对同市场中位数 '+strongest.relative+' 个百分点。'}</p></article></div>
 <article><div className="rowhead"><h3><Icon name="radar"/>异动核查</h3><div>{['全部','观察','授权'].map(x=><button className={tab===x?'':'soft'} key={x} onClick={()=>select(x)}>{x}</button>)}</div></div>
 {watch.map((r:any)=><button key={r.m+r.t} className="mover" onClick={()=>find(r.t,r.m)}><b>{r.n}</b><small>{r.t}</small><span>{r.s}</span><b className={tone(r.ch)}>{pct(r.ch)}</b><small>相对中位数 {r.relative} 个百分点</small></button>)}
 {!watch.length&&<p>本轮没有符合条件的样本。</p>}</article></div>
}

export function Hearing({d,ticker,pick,rows,go}:any){
 const co=d.data.companies,c=co.find((v:any)=>v.t===ticker)||co[0]
 if(!c)return <article>没有待审公司。</article>
 const v=vote(c),r=rows.find((a:any)=>a.t==c.t),filing=c.filing
 return <div className="hearing"><div className="chooser">{co.map((a:any)=><button key={a.t} onClick={()=>pick(a.t)} className={a.t===c.t?'':'soft'}>{d.names[a.t]}　{a.voices.length}/5</button>)}</div>
 {['quotes_only','unconfigured'].includes(d.data.research?.state)&&<aside>当前为{d.data.research.state=='quotes_only'?'仅行情更新':'未配置模型'}；以下研究来自 {d.data.research.previousAt} 的旧快照，不作为本轮签核。</aside>}
 {c.scope=='observation'&&<aside>全池分层观察：该公司不在模拟交易授权池，本页只记录研究结论，不生成模拟订单。</aside>}
 {!d.canResume&&!r&&<aside>本次审议引用的报价与同市场最近交易日不一致，暂停使用旧价格。</aside>}
 <article><div className="rowhead"><h3>{c.question}</h3><small>{c.t}　{r?<Price code={r.t} price={r.p} day={day(r)} currency={r.m}>{cash[r.m]+r.p+' · '+pct(r.ch)}</Price>:'本期无有效报价'}</small></div>
 <div className="decision"><div><b>{v.title}</b><p>{v.reason||'缺少可验证的投决意见，不生成方向性结论。'}</p></div>
 <div><b>{v.approved===true?'模型风控同意':v.approved===false?'模型风控否决':'风控尚未签核'}</b><p>{v.risk||c.decision}</p></div></div>
 <p><b>下一次核查　</b>{c.check} {c.stop}</p>
 {filing&&<p><a href={filing.url} target="_blank" rel="noreferrer">{filing.period} · {filing.current?'财务数据':'历史参考'}</a>　{filing.facts}</p>}
 <small>控制器记录　{c.decision}　</small><button className="soft" onClick={()=>go(6)}>核对模拟订单</button>
 </article>
 {roles.map((role,i)=>{
 const item=c.voices.find((x:any)=>x.role===role)
 return <article key={role} className={'voice '+(item?'':'absent')}><div className="rowhead"><b>{i+1}　{role}</b><small>{item?item.model+'　·　'+item.source?.slice(0,10):'缺少有效回复'}</small></div>
 {item&&<details open={i===0||i===2}><summary>审议依据</summary><p>{String(parse(item)?.reason||item.text).replace(/[*#`]/g,'').replace(/\n{3,}/g,'\n\n').trim()}</p></details>}</article>})}
 </div>
}
