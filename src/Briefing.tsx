import {Price,PriceTrace,quoteDate} from './Quote'
import {Field,Icon} from './Terminal'
import React,{useState} from 'react'
import {Language,translateText,useI18n} from './i18n'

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
export function reviewStatus(d:any,lang:Language='zh'){
 const snap=d.data,zh=lang==='zh'
 if(!snap)return zh?'还没有可引用的研究记录。':'No research record is available to cite.'
 const roleNames:Record<string,string>={行业研究员:'Industry Analyst',公司分析师:'Company Analyst',反方审查员:'Independent Skeptic',投资委员会:'Investment Committee',独立风险审查:'Independent Risk Review'}
 const decisionNames:Record<string,string>={建议建仓:'Proposed Buy',建议加仓:'Proposed Add',建议清仓:'Proposed Exit',建议减仓:'Proposed Reduce',维持仓位:'Hold',继续观察:'Watch',回避:'Avoid',证据不足:'Insufficient Evidence',尚未形成决议:'No Decision'}
 const notes=snap.companies.map((c:any)=>{
  const missing=roles.filter(role=>!c.voices.some((r:any)=>r.role===role))
  const decision=vote(c),tr=(x:string)=>translateText(x,lang)
  const absent=missing.length?(zh?'缺少'+missing.join('、')+'的有效意见。':'Missing valid opinions: '+missing.map(r=>roleNames[r]).join(', ')+'.'):(zh?decision.title:decisionNames[decision.title])+(zh?'。':'. ')+tr(decision.reason||'')
  return tr(d.names[c.t])+'　'+absent+'\n'+(zh?'下一步：':'Next step: ')+tr(c.check)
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
 const {lang,t}=useI18n(),zh=lang==='zh'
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
 <div className="opening"><Field/><div className="judgement"><span><Icon name="pulse"/>{demo?t('合成演练'):d.busy?(zh?'本轮研究进行中 · 上次记录':'Research in Progress · Previous Record'):carried?(research.state=='quotes_only'?(zh?'仅行情更新 · 最近有效研究':'Quotes Only · Latest Valid Research'):(zh?'未配置模型 · 最近有效研究':'Models Not Configured · Latest Valid Research')):(zh?'本次投资简报':'Current Investment Brief')}</span>
 <h2>{demo?(zh?'查看模拟提案':'Review Paper Proposals'):awaiting.length?awaiting.length+(zh?' 份提案待审批':' proposals awaiting approval'):carried?(zh?'本轮未发起新审议':'No New Review This Round'):incomplete.length?(zh?'审议尚未完成，暂无待批提案':'Review Incomplete; No Pending Proposals'):(zh?'本轮没有待批提案':'No Pending Proposals This Round')}</h2>
 <p>{awaiting.length?(zh?'最近截止时间 ':'Earliest deadline ')+awaiting.map((x:any)=>x.due).sort()[0].slice(0,16).replace('T',' '):demo?(zh?'在模拟交易页比较不同决策对两个账户的影响。':'Compare how different decisions affect the two accounts in Paper Trading.'):carried?
 (zh?'行情、净值、风险与合规旧订单已更新；展示的是 ':'Quotes, NAV, risk, and eligible existing orders were updated. Research shown is from ')+(research.previousAt||(zh?'此前':'an earlier run'))+(zh?' 的研究，不作为本轮签核。':' and is not valid for approval this round.'):
 incomplete.length?(zh?'已收回 '+all+' / '+(companies.length*5)+' 份意见。'+incomplete.map((c:any)=>d.names[c.t]).join('、')+' 仍缺少完整签核。':'Received '+all+' / '+(companies.length*5)+' opinions. '+incomplete.map((c:any)=>t(d.names[c.t])).join(', ')+' still lack complete approval.'):(zh?'请核对投委会结论与风控意见，已有订单的状态见模拟交易。':'Review the committee conclusion and risk opinion. Existing order status is available in Paper Trading.')}</p>
 <button onClick={()=>go(awaiting.length||demo?6:4)}>{awaiting.length||demo?(zh?'处理模拟提案':'Review Paper Proposals'):(zh?'查看投委会记录':'View Committee Records')}　›</button></div>
 <div className="account"><span><Icon name="bars" size={15}/>{zh?'人机协作账户 · 模拟净值':'Human-led Account · Paper NAV'}</span><h2>¥ {books.CIO.nav.toLocaleString('zh-CN',{maximumFractionDigits:2})}</h2>
 <p>{t('现金')} {(books.CIO.cash/books.CIO.nav*100).toFixed(1)}%　{zh?'持仓':'Positions'} {positions.length} {t('家')}　{t('回撤')} {(100*books.CIO.drawdown).toFixed(2)}%</p>
 <button onClick={()=>go(5)}>{!positions.length?(zh?'空仓，暂无股票风险敞口':'No positions or equity exposure'):selected.length?(zh?'持仓异动　':'Position move · ')+t(selected[0].n)+' '+pct(selected[0].ch):(zh?'持仓报价待更新':'Position quotes pending')}　›</button></div></div>
 <div className="breadth">{Object.entries(markets).map(([m,name])=>{
 const set=rows.filter((r:any)=>r.m==m),up=set.filter((r:any)=>r.ch>0).length,down=set.filter((r:any)=>r.ch<0).length,mid=median(set.map((r:any)=>r.ch))
 return <button key={m} onClick={()=>find('',m)}><b><code>{m=='A'?'CN':m}</code>{t(name)}</b> <small>{set.length} {t('家')}　{set.length?day(set[0]).slice(5):''}</small>
 <div><em className={tone(mid)}>{pct(mid)}</em><small>{zh?'样本中位数':'Sample Median'}</small></div>
 <div className="bar"><i style={{width:100*up/(set.length||1)+'%'}}/><i style={{width:100*down/(set.length||1)+'%'}}/></div>
 <small>{up} {zh?'涨':'up'}　{set.length-up-down} {zh?'平':'flat'}　{down} {zh?'跌':'down'}</small></button>})}</div>
 </article>
 <div className="caption">{demo?(zh?'合成测试数据':'Synthetic Test Data'):rows.length+(zh?' 条同市场最近交易日样本 · ':' latest same-market samples · ')+excluded+(zh?' 条较早或无效行情已剔除 · 非全市场数据，盘中价格可能变化':' stale or invalid quotes excluded · Not a full-market dataset; intraday prices may change')}</div>
 <div className="focusrow"><article><h3><Icon name="building"/>{zh?'重点公司':'Focus Companies'}　<small>{zh?'选取一家公司查看审议':'Select a company to view its review'}</small></h3>
 {companies.map((c:any)=>{
 const r=rows.find((x:any)=>x.t==c.t),v=vote(c)
 return <button className="focusitem" key={c.t} onClick={()=>inspect(c.t)}>
 <div><b>{t(d.names[c.t])}</b> <small>{c.t}</small><span>{c.scope=='observation'?t('观察池')+' · ':''}{t(v.title)}　{c.voices.length}/5</span><div className="steps">{roles.map(role=><i key={role} title={t(role)} className={c.voices.some((v:any)=>v.role==role)?'complete':''}/>)}</div></div>
 <div><Spark t={c.t} m={r?.m} series={snap.bars?.[c.t]||r?.series}/><em className={tone(r?.ch)}>{r?pct(r.ch):(zh?'报价待更新':'Quote pending')}</em></div>
 <p>{t(concise(v.reason||c.question)).split(/(?<=[.。!?])/)[0].replace(/[。？?]$/,'')}{c.voices.length?(zh?'。':'.'):(zh?'？':'?')}</p>
 </button>})}</article>
 <article className="rotation"><h3><Icon name="network"/>{zh?'板块温度':'Sector Momentum'}　<small>{zh?'涨跌幅中位数':'Median Price Change'}</small></h3>
 {ranked.map(({s,value,members}:any)=><button key={s} onClick={()=>find(s,'')}><span>{t(s)}</span><small>{members.length}</small><div className="track"><i className={tone(value)} style={{width:Math.min(50,Math.abs(value||0)/Math.max(1,...ranked.map((g:any)=>Math.abs(g.value||0)))*50)+'%'}}/></div><b className={tone(value)}>{pct(value)}</b></button>)}
 <p>{top&&(zh?t(top.s)+' 样本中位数居前，'+top.members.filter((m:any)=>m.ch>0).length+' / '+top.members.length+' 家上涨。':t(top.s)+' leads by sample median; '+top.members.filter((m:any)=>m.ch>0).length+' / '+top.members.length+' names rose.')}{strongest&&(zh?'观察池优先核查 '+strongest.n+'，相对同市场中位数 '+strongest.relative+' 个百分点。':' Watchlist priority: '+t(strongest.n)+', '+strongest.relative+' pp versus the same-market median.')}</p></article></div>
 <article><div className="rowhead"><h3><Icon name="radar"/>{zh?'异动核查':'Price-move Review'}</h3><div>{['全部','观察','授权'].map(x=><button className={tab===x?'':'soft'} key={x} onClick={()=>select(x)}>{t(x)}</button>)}</div></div>
 {watch.map((r:any)=><button key={r.m+r.t} className="mover" onClick={()=>find(r.t,r.m)}><b>{t(r.n)}</b><small>{r.t}</small><span>{t(r.s)}</span><b className={tone(r.ch)}>{pct(r.ch)}</b><small>{zh?'相对中位数':'vs. Median'} {r.relative} pp</small></button>)}
 {!watch.length&&<p>{zh?'本轮没有符合条件的样本。':'No samples match this round.'}</p>}</article></div>
}

export function Hearing({d,ticker,pick,rows,go}:any){
 const {lang,t}=useI18n(),zh=lang==='zh'
 const co=d.data.companies,c=co.find((v:any)=>v.t===ticker)||co[0]
 if(!c)return <article>{zh?'没有待审公司。':'No companies are awaiting review.'}</article>
 const v=vote(c),r=rows.find((a:any)=>a.t==c.t),filing=c.filing
 return <div className="hearing"><div className="chooser">{co.map((a:any)=><button key={a.t} onClick={()=>pick(a.t)} className={a.t===c.t?'':'soft'}>{t(d.names[a.t])}　{a.voices.length}/5</button>)}</div>
 {['quotes_only','unconfigured'].includes(d.data.research?.state)&&<aside>{zh?'当前为':'Current mode: '}{d.data.research.state=='quotes_only'?(zh?'仅行情更新':'quotes only'):(zh?'未配置模型':'models not configured')}{zh?'；以下研究来自 ':'. The research below comes from the previous snapshot at '} {d.data.research.previousAt}{zh?' 的旧快照，不作为本轮签核。':' and is not valid for approval this round.'}</aside>}
 {c.scope=='observation'&&<aside>{zh?'全池分层观察：该公司不在模拟交易授权池，本页只记录研究结论，不生成模拟订单。':'Tiered universe observation: this company is outside the paper-trading authorization pool. This page records research only and does not generate paper orders.'}</aside>}
 {!d.canResume&&!r&&<aside>{zh?'本次审议引用的报价与同市场最近交易日不一致，暂停使用旧价格。':'The review quote differs from the latest same-market trading day. Stale prices are disabled.'}</aside>}
 <article><div className="rowhead"><h3>{t(c.question)}</h3><small>{c.t}　{r?<Price code={r.t} price={r.p} day={day(r)} currency={r.m}>{cash[r.m]+r.p+' · '+pct(r.ch)}</Price>:(zh?'本期无有效报价':'No valid quote this round')}</small></div>
 <div className="decision"><div><b>{t(v.title)}</b><p>{t(v.reason)|| (zh?'缺少可验证的投决意见，不生成方向性结论。':'No verifiable investment decision. No directional conclusion is generated.')}</p></div>
 <div><b>{v.approved===true?(zh?'模型风控同意':'Model Risk Approved'):v.approved===false?(zh?'模型风控否决':'Model Risk Rejected'):(zh?'风控尚未签核':'Risk Approval Pending')}</b><p>{t(v.risk||c.decision)}</p></div></div>
 <p><b>{zh?'下一次核查　':'Next Review　'}</b>{t(c.check)} {t(c.stop)}</p>
 {filing&&<p><a href={filing.url} target="_blank" rel="noreferrer">{t(filing.period)} · {filing.current?(zh?'财务数据':'Financial Data'):(zh?'历史参考':'Historical Reference')}</a>　{t(filing.facts)}</p>}
 <small>{zh?'控制器记录　':'Controller Record　'}{t(c.decision)}　</small><button className="soft" onClick={()=>go(6)}>{zh?'核对模拟订单':'Check Paper Orders'}</button>
 </article>
 {roles.map((role,i)=>{
 const item=c.voices.find((x:any)=>x.role===role)
 return <article key={role} className={'voice '+(item?'':'absent')}><div className="rowhead"><b>{i+1}　{t(role)}</b><small>{item?item.model+'　·　'+item.source?.slice(0,10):(zh?'缺少有效回复':'Valid response missing')}</small></div>
 {item&&<details open={zh&&(i===0||i===2)} data-original-text={zh?undefined:'model'}><summary>{zh?'审议依据':'Original Chinese Response'}</summary><p>{String(parse(item)?.reason||item.text).replace(/[*#`]/g,'').replace(/\n{3,}/g,'\n\n').trim()}</p></details>}</article>})}
 </div>
}
