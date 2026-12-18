import React,{useState,useEffect,useRef} from 'react'
import seeds from './catalog.json'
import './profiles.css'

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

function History({a,b,label}:{a:Series,b:Series,label:string}){
 if(!a?.length||!b?.length||a.length!==b.length||a.some(([day],i)=>b[i][0]!==day))return null
 const series=[a,b].map(xs=>xs.map(v=>100*(v[1]/xs[0][1]-1)))
 const bottom=Math.min(...series.flat()),span=Math.max(...series.flat())-bottom||1
 const y=(v:number)=>91-(v-bottom)*84/span
 return <div className="filechart">
 <small>区间涨跌　<i/> 个股　<i/> {label}　·　原币收盘价</small>
 <svg role="img" aria-label={'个股和'+label+'累计涨跌走势'} viewBox="0 0 580 102" preserveAspectRatio="none">
 <path d={'M0 '+y(0)+' H580'} stroke="var(--edge)" strokeDasharray="4 3" />
 {series.map((s,i)=><polyline key={i} fill="none" stroke={i?'var(--muted)':'var(--accent)'} strokeWidth={i?1.4:2.2} vectorEffect="non-scaling-stroke" points={s.map((v,j)=>580*j/(s.length-1)+','+y(v)).join(' ')}/>)}</svg>
 <div><small>{a[0][0]}　{a[0][1].toFixed(2)}</small><small>{a.at(-1)![1].toFixed(2)}　{a.at(-1)![0]}</small></div></div>
}
const issuerReport:Record<string,string>={
 '00981':'https://www1.hkexnews.hk/listedco/listconews/sehk/2026/1112/2026111200682.pdf',
 '01347':'https://www1.hkexnews.hk/listedco/listconews/sehk/2026/1105/2026110500668.pdf',
 '00992':'https://investor.lenovo.com/en/financial/results/press_2627_q2.pdf',
 '00522':'https://www.asmpt.com/en/investor-relations/news-events/asmpt-announces-2026-third-quarter-results-record-group-bookings-and-strong-earnings-across-semi-smt/'
}
function Financials({f,old,ticker}:{f?:Fact,old:boolean,ticker:string}){
 if(!f)return <article><h3>财务摘要</h3>尚未核实财务资料，保留行情与研究问题。</article>
 const p=f.periods[0]
 return <article className="filefinance">
 <div className="filehead"><h3>经营表现</h3><small>{p.start} 至 {p.end}　{p.label}　{p.currency&&'报表原币为'+p.currency}</small></div>
 {old&&<aside>本次采集未通过核验，沿用上次财务摘要。</aside>}
 <div className="filefigs">{[['营收同比',p.revenueYoY],['归母净利润同比',p.profitYoY],['归母净利率',p.margin]].map(([k,v])=><div key={k}><small>{k}</small><b>{typeof v==='number'?(k==='归母净利率'?v.toFixed(2)+'%':pct(v)):'—'}</b></div>)}</div>
 <div className="scroll"><table><thead><tr><th>报告区间</th><th>口径</th><th>原币</th><th>营收（亿）</th><th>归母（亿）</th><th>营收同比</th></tr></thead>
 <tbody>{f.periods.map(r=><tr key={r.end}><td>{r.start} 至 {r.end}</td><td>{r.label}</td><td>{r.currency||'待核'}</td><td>{num(r.revenue)}</td><td>{num(r.income)}</td><td>{pct(r.revenueYoY)}</td></tr>)}</tbody></table></div>
 <small>各期按表内起止日期读取，累计数不能相加。同比取自数据商，亏损期需核对基数。{f.periods.some(r=>r.revenue==null)&&'汇总金额的折算口径待核，仅列比率。'}</small>
 <div className="filefoot"><Link url={f.source}>东方财富财务摘要</Link>{issuerReport[ticker]&&<><Link url={issuerReport[ticker]}>截至 2026 年 9 月的业绩公告</Link><small>核对金额时请区分单季与累计数据。</small></>}{f.currencySource&&<Link url={f.currencySource}>报表币种</Link>}
 <small>{p.notice?'数据商记录日期 '+p.notice:'未提供公告日，仅供当下查阅'}　采集 {f.at.slice(0,10)} · {f.hash.slice(0,8)}</small></div>
 </article>
}
export function Profiles({d,panel,demo,target,inspect,values,value}:{values:any,value:(t:string)=>void,d:any,panel:any,demo:boolean,target:string,inspect:(t:string)=>void}){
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
 <div className="filehead"><h3>{demo?'演练名单':'公司目录'}</h3><small>{groups.size} 家 · {listed.size} 只证券</small></div>
 <input aria-label="检索公司" placeholder="公司、代码或产品，如 光模块" value={term} onChange={e=>{search(e.target.value);select('')}}/>
 <div className="filefilters">
 <select aria-label="档案市场" value={m} onChange={e=>scope(e.target.value)}><option value="">全部市场</option>{Object.entries(markets).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select>
 <select aria-label="档案行业" value={sector} onChange={e=>choose(e.target.value)}><option value="">全部行业</option>{Array.from(new Set([...listed.values()].map(s=>s.sector))).map(k=><option key={k}>{k}</option>)}</select>
 </div>
 <div className="filetiers">{['','深研','基础池','扩展池'].map(k=><button key={k} aria-pressed={tier===k} onClick={()=>filter(k)}>{k||'全部'}</button>)}</div>
 <div className="filehead"><small>匹配 {show.length} 家</small><button className="textlink" onClick={reset}>重置筛选</button></div>
 <div className="filelist">{show.map(({id,selected:s,xs})=><button key={id} data-company={id} aria-current={active?.id===id?'true':undefined} onClick={()=>pick(s.t)}>
 <span><b>{s.n}</b><small>{s.sector}　{xs.length>1?'A + H':markets[s.m]}</small></span><span>{s.t}<small>{rank(id)}</small></span></button>)}</div>
 </article>
 if(!active)return <div className="files">{archive}<article>未找到匹配的公司。请尝试证券代码或重置筛选。</article></div>
 const {id,xs,selected:s}=active,t=s.t
 const estimate=values?.rows?.find((x:any)=>x.t===t)
 const row=all.find(x=>x.t===t),hist=pool.find(x=>x.t===t)
 const cash=panel?.cash?.[id],casefile=data?.companies.find((v:any)=>v.t===id),filing=casefile?.filing
 const replay=data?.backtest?.find((v:any)=>v.t===t)
 const history=panel&&files?.history?.id===panel.id?files?.history:undefined
 const quoteDate=row?.session|| (row?.epoch?new Intl.DateTimeFormat('sv-SE',{timeZone:s.m==='US'?'America/New_York':'Asia/Shanghai'}).format(new Date(row.epoch*1000)):'')
 const peers=pool.filter(x=>x.sector===s.sector&&x.m===s.m).sort((x,y)=>y.ret-x.ret)
 return <div className="files">{archive}<div ref={detail} className="filedetail" key={t}>
 <article><div className="filehead"><div><small>{rank(id)}　/　{s.sector}　/　{markets[s.m]}　{t}</small>
 <h2>{s.n} <small>{s.angle}</small></h2></div>
 <div className="fileprice">
 {row?<><b>{row.p} <small>{currency[s.m]}</small> <span className={sign(row.ch)}>{pct(row.ch)}</span></b><small>{demo?'合成演练':quoteDate+' 行情快照'}</small></>:<small>本轮无对应代码报价</small>}
 </div></div>
 {xs.length>1&&<div>{xs.map(l=><button className={l.t===t?'':'soft'} key={l.t} onClick={()=>{scope('');search('');select(l.t)}}>{markets[l.m]} {l.t}</button>)}<small> 同一发行人，分别显示股价与报表口径。</small></div>}
 {id==='P'&&<p>原代码 PSTG。旧代码报价不拼入新代码序列。 <Link url="https://investor.everpuredata.com/investor-resources/faqs/default.aspx">公司说明</Link></p>}
 {id==='301398'&&<aside>原存储标签待纠正，暂不参与板块比较。 <Link url="https://static.cninfo.com.cn/finalpage/2026-04-29/1225234732.PDF#page=10">核对主营业务</Link></aside>}
 {id==='300223'&&<small>原简称北京君正。<Link url="https://static.cninfo.com.cn/finalpage/2026-08-12/1225469525.PDF#page=1">证券简称公告</Link></small>}
 {id==='00981'&&<small><Link url="https://www.smics.com/uploads/67f64175/c00981.pdf#page=15">中芯国际上市信息</Link>　投委会审议仅对应港股 00981。</small>}
 <p className="filequestion"><b>研究问题　</b>{s.question}</p>
 {!demo&&hist&&s.sector!=='分类待核'?<>
 <div className="filefigs">{[['三个月',hist.ret],['近 20 日',hist.recent],['最大回撤',hist.dd],['年化波动',hist.vol]].map(([k,v])=><div key={k}><small>{k}</small><b className={k==='年化波动'?'':sign(v)}>{k==='年化波动'?v.toFixed(2)+'%':pct(v)}</b></div>)}</div>
 <History a={history?.series[t]||[]} b={history?.series[s.m]||[]} label={panel.markets[s.m].benchmark.name}/>
 <small>{panel.start} 至 {panel.end}　相对{panel.markets[s.m].benchmark.name} {hist.excess.toFixed(2)} 个百分点　同市场同行涨跌排名 {peers.findIndex(x=>x.t===t)+1} / {peers.length}</small>
 <div className="filefoot">{history?.urls[t]&&<Link url={history.urls[t]}>日线来源</Link>}{history?.extra[t]&&<Link url={history.extra[t]}>腾讯补收盘</Link>}<small>快照 {panel.id.slice(0,12)}</small></div></>:!demo&&<small>暂无可比三个月数据。{panel?.errors[t]}</small>}
 </article>
 {!demo&&<article><div className="filehead"><h3>估值与盈利预测</h3><button className="soft" onClick={()=>value(t)}>查看估值依据</button></div>
 {estimate&&Date.now()-Date.parse(values.at)>36*3600000?<small>历史估值已过期，待更新</small>:estimate?<><b>{estimate.decision}　·　{estimate.tag}</b><p>{estimate.reason}</p><small>{values.end} 收盘　·　{estimate.scenarios?.map((s:any)=>s.name+' '+(s.value?.toFixed(2)??'—')).join('　')} {estimate.scenarios?estimate.currency:''}　仅供研究</small></>:<small>等待估值数据</small>}</article>}
 {!demo&&<Financials ticker={t} f={files?.files[t]} old={!!files?.gaps.includes(t)}/>}
 {!demo&&id==='MU'&&<article><h3>核对记录　<small>2027 财年第一季度 · 截至 2026-12-03</small></h3>
 <p>公司披露季度营收 636.1 亿美元，高于上季指引上限 630 亿美元。需继续跟踪毛利率和扩产投入。</p>
 <Link url="https://investors.micron.com/news/press-release/2026/Micron-Technology-Inc--Reports-Record-Results-for-the-First-Quarter-of-Fiscal-2027/default.aspx">美光业绩公告</Link>　<Link url="https://investors.micron.com/news/press-release/2026/Micron-Technology-Inc--Reports-Record-Fiscal-Fourth-Quarter-and-Full-Year-2026-Results/default.aspx">上季指引</Link></article>}
 {cash&&<article><h3>现金流核对　<small>{cash.period}　{cash.unit}合并口径</small></h3>
 <p>财年前九个月自由现金流 {cash.fcf.toFixed(2)} 亿{cash.unit}，滚动四季 {cash.ttm.toFixed(2)} 亿{cash.unit}。{cash.thesis}</p>
 <Link url={cash.report}>原始季报</Link>　<Link url={cash.annual}>年度披露</Link></article>}
 {casefile?<article><div className="filehead"><h3>深研记录　{casefile.t}</h3><button className="soft" onClick={()=>inspect(id)}>查看审议 {casefile.voices.length}/5</button></div>
 <small>{casefile.decision}</small><p>{casefile.question}　{casefile.check} {casefile.stop}</p>
 {!demo&&filing&&<><p><Link url={filing.url}>{filing.period} · {filing.current?'本轮核对':'历史参考'}</Link>　{filing.facts} {filing.calculation}</p><p>研究假设　{filing.bull}</p><p>反方观点　{filing.bear}</p></>}
 {casefile.voices.map((v:any)=><details key={v.role}><summary>{v.role} · {v.model}</summary><p>{v.text}</p></details>)}
 {replay&&<p><Link url={replay.url}>历史价格回放</Link>　{replay.start} 开盘至 {replay.end} 末条价格　{replay.entry.toFixed(2)} → {replay.close.toFixed(2)}　{replay.pct}%（原币，未扣成本）</p>}</article>:
 <article><b>基础档案</b>　尚未进入五角色审议。产品标签与研究问题供后续核实。</article>}
 </div></div>
}
