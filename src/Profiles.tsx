import {nodeFor} from './Industry'
import {Price,PriceTrace} from './Quote'
import React,{useState,useEffect,useRef} from 'react'
import seeds from './catalog.json'
import './profiles.css'
import {useI18n} from './i18n'

type Listing=typeof seeds[number]
type Period={start:string,end:string,label:string,notice:string|null,currency:string|null,revenue:number|null,income:number|null,revenueYoY:number|null,profitYoY:number|null,margin:number|null}
type Fact={name:string,at:string,periods:Period[],source:string,hash:string,currencySource?:string}
type Series=[string,number][]
type Files={id:string,files:Record<string,Fact>,gaps:string[],history?:{id:string,series:Record<string,Series>,urls:Record<string,string>,extra:Record<string,string>}}
const markets:Record<string,string>={A:'A 股',HK:'港股',US:'美股'}
const currency:Record<string,string>={A:'人民币',HK:'港元',US:'美元'}
const issuer=(t:string)=>t==='688981'?'00981':t==='PSTG'?'P':t
const sign=(x:number)=>x>0?'up':x<0?'down':''
const pct=(x:number|null)=>x==null?'—':(x>0?'+':'')+x.toFixed(2)+'%'
const num=(x:number|null)=>x==null?'—':(x/1e8).toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2})
const normalize=(s:string)=>s.toLowerCase().replace(/[\s.-]/g,'')
const aliases:Record<string,string>={P:'Pure Storage PSTG', '300223':'北京君正','00981':'SMIC 0981',NVDA:'Nvidia',AMD:'Advanced Micro Devices',MU:'Micron',TSM:'TSMC 台灣積體電路',GOOGL:'Alphabet 谷歌'}
function Link({url,children}:{url:string,children:React.ReactNode}){
 return /^https:\/\//.test(url)?<a href={url} target="_blank" rel="noreferrer">{children} ↗</a>:<span>{url}</span>
}

function History({a,b,label,code,market}:{code:string,market:string,a:Series,b:Series,label:string}){
 const {lang}=useI18n(),zh=lang==='zh'
 if(!a?.length||!b?.length||a.length!==b.length||a.some(([day],i)=>b[i][0]!==day))return null
 return <div className="filechart">
 <small>{zh?'区间涨跌':'Period Return'}　<i/> {zh?'个股':'Stock'}　<i/> {label}　·　{zh?'原币收盘价':'Local-currency Close'}</small>
 <PriceTrace a={a} b={b} code={code} market={market} label={label}/>
 <div><small>{a[0][0]}　{a[0][1].toFixed(2)}</small><small>{a.at(-1)![1].toFixed(2)}　{a.at(-1)![0]}</small></div></div>
}
const issuerReport:Record<string,string>={
 '00981':'https://www1.hkexnews.hk/listedco/listconews/sehk/2026/1112/2026111200682.pdf',
 '01347':'https://www1.hkexnews.hk/listedco/listconews/sehk/2026/1105/2026110500668.pdf',
 '00992':'https://investor.lenovo.com/en/financial/results/press_2627_q2.pdf',
 '00522':'https://www.asmpt.com/en/investor-relations/news-events/asmpt-announces-2026-third-quarter-results-record-group-bookings-and-strong-earnings-across-semi-smt/'
}
function Financials({f,old,ticker}:{f?:Fact,old:boolean,ticker:string}){
 const {lang,t}=useI18n(),zh=lang==='zh'
 if(!f)return <article><h3>{zh?'财务摘要':'Financial Summary'}</h3>{zh?'尚未核实财务资料，保留行情与研究问题。':'Financial information is unverified. Quotes and research questions remain available.'}</article>
 const p=f.periods[0]
 return <article className="filefinance">
 <div className="filehead"><h3>{zh?'经营表现':'Operating Performance'}</h3><small>{p.start} — {p.end}　{t(p.label)}　{p.currency&&(zh?'报表原币为':'Reporting currency: ')+t(p.currency)}</small></div>
 {old&&<aside>{zh?'本次采集未通过核验，沿用上次财务摘要。':'The latest collection failed verification; the previous financial summary is shown.'}</aside>}
 <div className="filefigs">{[[zh?'营收同比':'Revenue YoY',p.revenueYoY],[zh?'归母净利润同比':'Net Income YoY',p.profitYoY],[zh?'归母净利率':'Net Margin',p.margin]].map(([k,v])=><div key={k}><small>{k}</small><b>{typeof v==='number'?(k===(zh?'归母净利率':'Net Margin')?v.toFixed(2)+'%':pct(v)):'—'}</b></div>)}</div>
 <div className="scroll"><table><thead><tr><th>{zh?'报告区间':'Reporting Period'}</th><th>{zh?'口径':'Basis'}</th><th>{zh?'原币':'Currency'}</th><th>{zh?'营收（亿）':'Revenue (100m)'}</th><th>{zh?'归母（亿）':'Net Income (100m)'}</th><th>{zh?'营收同比':'Revenue YoY'}</th></tr></thead>
 <tbody>{f.periods.map(r=><tr key={r.end}><td>{r.start} — {r.end}</td><td>{t(r.label)}</td><td>{t(r.currency||(zh?'待核':'Unverified'))}</td><td>{num(r.revenue)}</td><td>{num(r.income)}</td><td>{pct(r.revenueYoY)}</td></tr>)}</tbody></table></div>
 <small>{zh?'各期按表内起止日期读取，累计数不能相加。同比取自数据商，亏损期需核对基数。':'Periods follow the stated start and end dates. Cumulative figures cannot be added. Year-over-year figures come from the data vendor; loss periods require a base-period check.'}{f.periods.some(r=>r.revenue==null)&&(zh?'汇总金额的折算口径待核，仅列比率。':' Conversion of aggregate amounts is unverified; only ratios are shown.')}</small>
 <div className="filefoot"><Link url={f.source}>{zh?'东方财富财务摘要':'Eastmoney Financial Summary'}</Link>{issuerReport[ticker]&&<><Link url={issuerReport[ticker]}>{zh?'截至 2026 年 9 月的业绩公告':'Results Announcement through September 2026'}</Link><small>{zh?'核对金额时请区分单季与累计数据。':'Distinguish quarterly and cumulative amounts when checking figures.'}</small></>}{f.currencySource&&<Link url={f.currencySource}>{zh?'报表币种':'Reporting Currency'}</Link>}
 <small>{p.notice?(zh?'数据商记录日期 ':'Vendor record date ')+p.notice:(zh?'未提供公告日，仅供当下查阅':'No filing date supplied; current reference only')}　{zh?'采集':'Collected'} {f.at.slice(0,10)} · {f.hash.slice(0,8)}</small></div>
 </article>
}
export function Profiles({d,panel,demo,target,inspect,values,value,map}:{map:(s:string,i?:number)=>void,values:any,value:(t:string)=>void,d:any,panel:any,demo:boolean,target:string,inspect:(t:string)=>void}){
 const {lang,t:tr}=useI18n(),zh=lang==='zh'
 const [files,set]=useState<Files>()
 const [key,select]=useState(target),[term,search]=useState(''),[sector,choose]=useState(''),[m,scope]=useState(''),[tier,filter]=useState('')
 const detail=useRef<HTMLDivElement>(null)
 useEffect(()=>{
   if(demo)return
   let alive=true
   const load=async()=>{try{const r=await fetch('/profiles.json',{cache:'no-store'});if(!r.ok)return
     const p=await r.json();if(alive&&p?.files)set(p)
   }catch{/* The public files are optional on initial startup. */}}
   load()
   const timer=setInterval(load,180000)
   return ()=>{alive=false;clearInterval(timer)}
 },[demo])
 const data=d.data,snap=data?.snap,all:any[]=snap?.rows||[],pool:any[]=panel?.rows||[]
 const listed=new Map<string,Listing>()
 if(!demo)for(const s of seeds)listed.set(s.t,s)
 for(const r of [...pool,...all]){
    if(r.t==='PSTG'||listed.has(r.t))continue
    listed.set(r.t,{t:r.t,m:r.m,n:r.n,sector:r.s||r.sector,angle:'新增候选',question:'先核实主营产品、客户与收入结构。'})
 }
 const groups=new Map<string,Listing[]>()
 for(const l of listed.values()){
   const id=issuer(l.t)
   if(!groups.has(id))groups.set(id,[])
   groups.get(id)!.push(l)
 }
 const base=new Set(Object.keys(d.names))
 const deep=new Set<string>((data?.companies||[]).map((x:any)=>x.t))
 const rank=(id:string)=>deep.has(id)?'深研':base.has(id)?'基础池':'扩展池'
 const query=normalize(term)
 const show=Array.from(groups).flatMap(([id,xs])=>{
   if(tier&&rank(id)!==tier)return []
   const options=xs.filter(s=>(!m||s.m===m)&&(!sector||sector===s.sector))
   const matches=options.filter(s=>[s.t,s.n,s.angle,s.sector,aliases[id],files?.files[s.t]?.name,pool.find(v=>v.t===s.t)?.n].some(x=>x&&normalize(x).includes(query)))
   if(!matches.length)return []
   return [{id,xs,selected:matches.find(s=>s.t===key)||matches.find(s=>s.t.toLowerCase()===query)||matches[0]}]
 }).sort((a,b)=>Number(b.selected.t.toLowerCase()===query)-Number(a.selected.t.toLowerCase()===query))
 const active=show.find(x=>x.id===issuer(key))||show[0]
 const reset=()=>{choose('');scope('');filter('');search('');select('')}
 function pick(t:string){
   select(t)
   if(window.innerWidth<=850)requestAnimationFrame(()=>detail.current?.scrollIntoView({block:'start'}))
 }
 const archive=<article className="directory">
 <div className="filehead"><h3>{demo?(zh?'演练名单':'Rehearsal List'):(zh?'公司目录':'Company Directory')}</h3><small>{groups.size} {zh?'家':'companies'} · {listed.size} {zh?'只证券':'securities'}</small></div>
 <input aria-label={zh?'检索公司':'Search companies'} placeholder={zh?'公司、代码或产品，如 光模块':'Company, ticker, or product'} value={term} onChange={e=>{search(e.target.value);select('')}}/>
 <div className="filefilters">
 <select aria-label={zh?'档案市场':'Profile market'} value={m} onChange={e=>scope(e.target.value)}><option value="">{tr('全部市场')}</option>{Object.entries(markets).map(([k,v])=><option key={k} value={k}>{tr(v)}</option>)}</select>
 <select aria-label={zh?'档案行业':'Profile industry'} value={sector} onChange={e=>choose(e.target.value)}><option value="">{zh?'全部行业':'All Industries'}</option>{Array.from(new Set([...listed.values()].map(s=>s.sector))).map(k=><option key={k} value={k}>{tr(k)}</option>)}</select>
 </div>
 <div className="filetiers">{['','深研','基础池','扩展池'].map(k=><button key={k} aria-pressed={tier===k} onClick={()=>filter(k)}>{k?tr(k):tr('全部')}</button>)}</div>
 <div className="filehead"><small>{zh?'匹配':'Matches'} {show.length} {zh?'家':'companies'}</small><button className="textlink" onClick={reset}>{zh?'重置筛选':'Reset Filters'}</button></div>
 <div className="filelist">{show.map(({id,selected:s,xs})=><button key={id} data-company={id} aria-current={active?.id===id?'true':undefined} onClick={()=>pick(s.t)}>
 <span><b>{tr(s.n)}</b><small>{tr(s.sector)}　{xs.length>1?'A + H':tr(markets[s.m])}</small></span><span>{s.t}<small>{tr(rank(id))}</small></span></button>)}</div>
 </article>
 if(!active)return <div className="files">{archive}<article>{zh?'未找到匹配的公司。请尝试证券代码或重置筛选。':'No matching company. Try a ticker or reset the filters.'}</article></div>
 const {id,xs,selected:s}=active,t=s.t
 const estimate=values?.rows?.find((x:any)=>x.t===t)
 const row=all.find(x=>x.t===t),hist=pool.find(x=>x.t===t)
 const cash=panel?.cash?.[id],casefile=data?.companies.find((v:any)=>v.t===id),filing=casefile?.filing
 const replay=data?.backtest?.find((v:any)=>v.t===t)
 const history=panel&&files?.history?.id===panel.id?files?.history:undefined
 const quoteDate=row?.session|| (row?.epoch?new Intl.DateTimeFormat('sv-SE',{timeZone:s.m==='US'?'America/New_York':'Asia/Shanghai'}).format(new Date(row.epoch*1000)):'')
 const peers=pool.filter(x=>x.sector===s.sector&&x.m===s.m).sort((x,y)=>y.ret-x.ret)
 return <div className="files">{archive}<div ref={detail} className="filedetail" key={t}>
 <article><div className="filehead"><div><small>{tr(rank(id))}　/　{tr(s.sector)}　/　{tr(markets[s.m])}　{t}</small>
 <h2>{tr(s.n)} <small>{tr(s.angle)}</small></h2></div>
 <div className="fileprice">
 {row?<><b><Price day={demo?(zh?'合成演练':'Synthetic Mode'):quoteDate} price={row.p} currency={s.m} code={t}>{row.p}</Price> <small>{tr(currency[s.m])}</small> <span className={sign(row.ch)}>{pct(row.ch)}</span></b><small>{demo?(zh?'合成演练':'Synthetic Mode'):quoteDate+(zh?' 行情快照':' quote snapshot')}</small></>:<small>{zh?'本轮无对应代码报价':'No quote for this ticker in the current round'}</small>}
 </div></div>
 {xs.length>1&&<div>{xs.map(l=><button className={l.t===t?'':'soft'} key={l.t} onClick={()=>{scope('');search('');select(l.t)}}>{tr(markets[l.m])} {l.t}</button>)}<small> {zh?'同一发行人，分别显示股价与报表口径。':'Same issuer; prices and reporting bases are shown separately.'}</small></div>}
 {id==='P'&&<p>{zh?'原代码 PSTG。旧代码报价不拼入新代码序列。':'Former ticker PSTG. Quotes under the old ticker are not appended to the new series.'} <Link url="https://investor.everpuredata.com/investor-resources/faqs/default.aspx">{zh?'公司说明':'Company Note'}</Link></p>}
 {id==='301398'&&<aside>{zh?'原存储标签待纠正，暂不参与板块比较。':'The previous memory-sector label requires correction; this security is excluded from sector comparison.'} <Link url="https://static.cninfo.com.cn/finalpage/2026-04-29/1225234732.PDF#page=10">{zh?'核对主营业务':'Verify Core Business'}</Link></aside>}
 {id==='300223'&&<small>{zh?'原简称北京君正。':'Former short name: Beijing Ingenic.'}<Link url="https://static.cninfo.com.cn/finalpage/2026-08-12/1225469525.PDF#page=1">{zh?'证券简称公告':'Ticker-name Announcement'}</Link></small>}
 {id==='00981'&&<small><Link url="https://www.smics.com/uploads/67f64175/c00981.pdf#page=15">{zh?'中芯国际上市信息':'SMIC Listing Information'}</Link>　{zh?'投委会审议仅对应港股 00981。':'Committee reviews cover Hong Kong-listed 00981 only.'}</small>}
 {!demo&&s.sector!=='分类待核'&&<button className="textlink" onClick={()=>map(s.sector,nodeFor(s.sector,t))}>{zh?'查看'+s.sector+'产业链 →':'View '+tr(s.sector)+' Industry Map →'}</button>}
 <p className="filequestion"><b>{zh?'研究问题　':'Research Question　'}</b>{tr(s.question)}</p>
 {!demo&&hist&&s.sector!=='分类待核'?<>
 <div className="filefigs">{[[zh?'三个月':'Three Months',hist.ret],[zh?'近 20 日':'Last 20 Days',hist.recent],[zh?'最大回撤':'Max Drawdown',hist.dd],[zh?'年化波动':'Annualized Volatility',hist.vol]].map(([k,v])=><div key={k}><small>{k}</small><b className={k===(zh?'年化波动':'Annualized Volatility')?'':sign(v)}>{k===(zh?'年化波动':'Annualized Volatility')?v.toFixed(2)+'%':pct(v)}</b></div>)}</div>
 <History code={t} market={s.m} a={history?.series[t]||[]} b={history?.series[s.m]||[]} label={tr(panel.markets[s.m].benchmark.name)}/>
 <small>{panel.start} — {panel.end}　{zh?'相对':'vs.'} {tr(panel.markets[s.m].benchmark.name)} {hist.excess.toFixed(2)} {zh?'个百分点':'pp'}　{zh?'同市场同行涨跌排名':'Same-market peer return rank'} {peers.findIndex(x=>x.t===t)+1} / {peers.length}</small>
 <div className="filefoot">{history?.urls[t]&&<Link url={history.urls[t]}>{zh?'日线来源':'Daily-price Source'}</Link>}{history?.extra[t]&&<Link url={history.extra[t]}>{zh?'腾讯补收盘':'Tencent Closing-price Supplement'}</Link>}<small>{zh?'快照':'Snapshot'} {panel.id.slice(0,12)}</small></div></>:!demo&&<small>{zh?'暂无可比三个月数据。':'No comparable three-month data.'}{tr(panel?.errors[t])}</small>}
 </article>
 {!demo&&<article><div className="filehead"><h3>{zh?'估值与盈利预测':'Valuation & Earnings Forecast'}</h3><button className="soft" onClick={()=>value(t)}>{zh?'查看估值依据':'View Valuation Basis'}</button></div>
 {estimate&&Date.now()-Date.parse(values.at)>36*3600000?<small>{zh?'历史估值已过期，待更新':'Historical valuation is stale and awaits an update'}</small>:estimate?<><b>{tr(estimate.decision)}　·　{tr(estimate.tag)}</b><p>{tr(estimate.reason)}</p><small>{values.end} {zh?'收盘':'close'}　·　{estimate.scenarios?.map((s:any)=>tr(s.name)+' '+(s.value?.toFixed(2)??'—')).join('　')} {estimate.scenarios?tr(estimate.currency):''}　{zh?'仅供研究':'Research only'}</small></>:<small>{zh?'等待估值数据':'Awaiting valuation data'}</small>}</article>}
 {!demo&&<Financials ticker={t} f={files?.files[t]} old={!!files?.gaps.includes(t)}/>}
 {!demo&&id==='MU'&&<article><h3>{zh?'核对记录':'Verification Record'}　<small>{zh?'2027 财年第一季度':'FY2027 Q1'} · 2026-12-03</small></h3>
 <p>{zh?'公司披露季度营收 636.1 亿美元，高于上季指引上限 630 亿美元。需继续跟踪毛利率和扩产投入。':'The company reported quarterly revenue of USD 63.61 billion, above the prior guidance ceiling of USD 63.0 billion. Gross margin and capacity investment require continued monitoring.'}</p>
 <Link url="https://investors.micron.com/news/press-release/2026/Micron-Technology-Inc--Reports-Record-Results-for-the-First-Quarter-of-Fiscal-2027/default.aspx">{zh?'美光业绩公告':'Micron Results Announcement'}</Link>　<Link url="https://investors.micron.com/news/press-release/2026/Micron-Technology-Inc--Reports-Record-Fiscal-Fourth-Quarter-and-Full-Year-2026-Results/default.aspx">{zh?'上季指引':'Prior-quarter Guidance'}</Link></article>}
 {cash&&<article><h3>{zh?'现金流核对':'Cash-flow Verification'}　<small>{tr(cash.period)}　{tr(cash.unit)}{zh?'合并口径':' consolidated basis'}</small></h3>
 <p>{zh?'财年前九个月自由现金流':'Nine-month FCF'} {cash.fcf.toFixed(2)} {zh?'亿':'00m '}{tr(cash.unit)}，{zh?'滚动四季':'trailing four quarters'} {cash.ttm.toFixed(2)} {zh?'亿':'00m '}{tr(cash.unit)}。{tr(cash.thesis)}</p>
 <Link url={cash.report}>{zh?'原始季报':'Original Quarterly Report'}</Link>　<Link url={cash.annual}>{zh?'年度披露':'Annual Disclosure'}</Link></article>}
 {casefile?<article><div className="filehead"><h3>{zh?'深研记录':'Full-review Record'}　{casefile.t}</h3><button className="soft" onClick={()=>inspect(id)}>{zh?'查看审议':'View Review'} {casefile.voices.length}/5</button></div>
 <small>{tr(casefile.decision)}</small><p>{tr(casefile.question)}　{tr(casefile.check)} {tr(casefile.stop)}</p>
 {!demo&&filing&&<><p><Link url={filing.url}>{tr(filing.period)} · {filing.current?(zh?'本轮核对':'Current Verification'):(zh?'历史参考':'Historical Reference')}</Link>　{tr(filing.facts)} {tr(filing.calculation)}</p><p>{zh?'研究假设':'Research Hypothesis'}　{tr(filing.bull)}</p><p>{zh?'反方观点':'Counterargument'}　{tr(filing.bear)}</p></>}
 {casefile.voices.map((v:any)=><details key={v.role} data-original-text={zh?undefined:'model'}><summary>{tr(v.role)} · {v.model}{zh?'':' · Original Chinese Response'}</summary><p>{v.text}</p></details>)}
 {replay&&<p><Link url={replay.url}>{zh?'历史价格回放':'Historical Price Replay'}</Link>　{replay.start} {zh?'开盘至':'open to'} {replay.end} {zh?'末条价格':'last price'}　{replay.entry.toFixed(2)} → {replay.close.toFixed(2)}　{replay.pct}% ({zh?'原币，未扣成本':'local currency, before costs'})</p>}</article>:
 <article><b>{zh?'基础档案':'Basic Profile'}</b>　{zh?'尚未进入五角色审议。产品标签与研究问题供后续核实。':'No five-role review yet. Product labels and research questions require further verification.'}</article>}
 </div></div>
}
