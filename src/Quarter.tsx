import {Price} from './Quote'
import React,{useEffect,useState} from 'react'
import {useI18n} from './i18n'

type Stats={ret:number,recent:number,dd:number,excess:number}
type Group=Stats&{count:number,up:number}
type Stock=Stats&{t:string,n:string,m:string,track:string,sector:string,end:number,vol:number,adjusted:number}
type Cash={t:string,period:string,unit:string,report:string,annual:string,revenueGrowth:number,cfoGrowth:number,profitGrowth:number,conversion:number,priorConversion:number,fcf:number,ttm:number,thesis:string,base?:number,price?:number,implied?:{rate:number,growth:number}[]}
type Panel={id:string,start:string,end:string,rows:Stock[],total:number,sectors:Record<string,Group>,cash:Record<string,Cash>,errors:Record<string,string>,notes:string[][],markets:Record<string,Group&{benchmark:{name:string,ret:number}}>}
const markets:Record<string,string>={A:'A 股',HK:'港股',US:'美股'}
const pct=(v:number)=> (v>0?'+':'')+v.toFixed(2)+'%'
const tone=(v:number)=>v>0?'up':v<0?'down':''
const columns={ret:'三个月',recent:'近 20 日',excess:'基准差 · 点',dd:'最大回撤'}
export function usePanel(){
 const [panel,set]=useState<Panel>()
 useEffect(()=>{
   let alive=true
   async function load(){
     try {
       const r=await fetch('/quarter.json',{cache:'no-store'})
       if(!r.ok)return
       const p=await r.json()
       if(alive)set(p?.id?p:undefined)
     } catch { /* Separate from the live desk. A first run can have no panel yet. */ }
   }
   load()
   const id=setInterval(load,120000)
   return ()=>{alive=false;clearInterval(id)}
 },[])
 return panel
}
export function PanelLink({p,open}:{p:Panel,open:()=>void}){
 const {lang,t}=useI18n(),zh=lang==='zh'
 const order=Object.entries(p.sectors).sort((a,b)=>b[1].excess-a[1].excess)
 const [name,top]=order[0]
 return <button className="quarterlink" onClick={open}>
 <b>{zh?'近三个月':'Last Three Months'}　{p.start} — {p.end}</b>
 <span>{p.rows.filter(r=>r.ret>0).length} / {p.rows.length} {zh?'只上涨':'advanced'}　·　{t(name)+(zh?'相对领先，基准差中位数 ':' leads; median excess return ')}{top.excess.toFixed(2)} {zh?'个百分点':'pp'}</span>
 <b>{zh?'查看行业与现金流 ›':'View Industries & Cash Flow ›'}</b></button>
}
export function Quarter({p,openFile,map}:{p:Panel,map:(s:string)=>void,openFile:(t:string)=>void}){
 const {lang,t}=useI18n(),zh=lang==='zh'
 const [industry,choose]=useState(''),[market,scope]=useState(''),[query,search]=useState('')
 const [sort,order]=useState<keyof Stats>('excess')
 const ranked=Object.entries(p.sectors).sort((a,b)=>b[1][sort]-a[1][sort])
 const rows=p.rows.filter(x=>(!industry||x.sector===industry)&&(!market||x.m===market)&&[x.t,x.n,x.track].join(' ').toLowerCase().includes(query.trim().toLowerCase())).sort((a,b)=>b[sort]-a[sort])
 const width=Math.max(1,...ranked.map(([,g])=>Math.abs(g[sort])))
 return <div className="quarter">
 <article><div className="line"><h3>{zh?'三个月观察窗':'Three-month Observation Window'}　<small>{p.start} — {p.end}</small></h3>
 <select aria-label={zh?'行业排序':'Industry ranking'} value={sort} onChange={e=>order(e.target.value as keyof Stats)}>{Object.entries(columns).map(([k,v])=><option value={k} key={k}>{t(v)}{zh?'中位数':' median'}</option>)}</select></div>
 <small>{zh?'三地已收盘的共同日期':'Common closed trading dates across three markets'} · {p.rows.length} / {p.total} {zh?'只入选 · 点击行业筛选下方明细':'included · Select an industry to filter the table'}</small>
 <div className="bench">{Object.entries(p.markets).map(([m,g])=><div key={m}><small>{t(markets[m])}　{g.up} / {g.count} {zh?'只上涨':'advanced'}</small><b className={tone(g.ret)}>{pct(g.ret)}</b>{t(g.benchmark.name)} {pct(g.benchmark.ret)}</div>)}</div>
 <div className="sectorgrid">{ranked.map(([s,g])=><button key={s} aria-pressed={industry===s} onClick={()=>choose(industry===s?'':s)}>
 <span>{t(s)} <small>{g.count}</small></span>
 <span className="qaxis"><span style={{width:Math.abs(g[sort])/width*49+'%',left:g[sort]<0?'auto':'50%',right:g[sort]<0?'50%':'auto',background:g[sort]<0?'var(--fall)':'var(--rise)'}}/></span>
 <b className={tone(g[sort])}>{sort==='excess'?g.excess.toFixed(2):pct(g[sort])}</b></button>)}</div>
 <small>{zh?'使用各市场原币收盘价，未计股息、汇兑与成本。基准差为逐只减去当地指数涨跌幅，单位为百分点。样本为当前观察名单，含同一公司不同上市证券。':'Local-currency closing prices exclude dividends, FX, and costs. Excess return subtracts the local index return security by security, in percentage points. The sample is the current watchlist and may include multiple listings of one company.'}</small>
 </article>
 <article><h3>{zh?'公司现金流':'Company Cash Flow'}　<small>{zh?'财年前九个月 · 同比 · 金额单位为亿':'First Nine Months · YoY · Amounts in 100 millions'}</small></h3>
 {Object.values(p.cash).map(c=><details key={c.t}><summary>{t(p.rows.find(x=>x.t===c.t)?.n||c.t)}　{t(c.period)}　{zh?'滚动四季自由现金流':'Trailing four-quarter FCF'} {c.ttm.toFixed(2)} {zh?'亿':'00m '}{t(c.unit)}</summary>
 <p>{zh?'营收':'Revenue'} {pct(c.revenueGrowth)}，{zh?'归母净利润':'net income attributable to shareholders'} {pct(c.profitGrowth)}，{zh?'经营现金净额':'net operating cash flow'} {pct(c.cfoGrowth)}。{zh?'经营现金净额占合并净利润由':'Operating cash flow / consolidated net income changed from'} {c.priorConversion.toFixed(1)}% {zh?'变为':'to'} {c.conversion.toFixed(1)}%。{zh?'前九个月自由现金流':'Nine-month FCF'} {c.fcf.toFixed(2)} {zh?'亿':'00m '}{t(c.unit)}。</p>
 {c.implied&&<p>{zh?'用滚动四季现金流除以前九个月摊薄加权股数，每股约':'Trailing four-quarter cash flow divided by nine-month diluted weighted shares gives approximately'} {c.base?.toFixed(2)} USD {zh?'。按期末价':'per share. Using the closing price of'} {c.price?.toFixed(2)} USD{zh?'、永续增长 3% 反推五年年化增速，':' and 3% perpetual growth, implied five-year annualized growth is '}{c.implied.map(a=>(zh?a.rate+'% 折现下约 ':'approximately ')+a.growth.toFixed(1)+'%'+(zh?'':' at a '+a.rate+'% discount rate')).join(zh?'，':', ')}。{zh?'未调整净现金、股权投资和未来稀释，仅为情景测算。':'Net cash, equity investments, and future dilution are not adjusted; this is a scenario calculation only.'}</p>}
 <p>{t(c.thesis)}　<a href={c.report} target="_blank" rel="noreferrer">{zh?'季报':'Quarterly Report'}</a> · <a href={c.annual} target="_blank" rel="noreferrer">{zh?'年报':'Annual Report'}</a></p></details>)}
 {!Object.keys(p.cash).length&&<p>{zh?'财报待人工复核。':'Filings await manual review.'}</p>}
 <small>{zh?'经营现金净额减购建长期资产现金支出，英伟达另扣相关本金支付。中芯国际按人民币合并口径。历史资料只供研究。':'FCF is operating cash flow less cash paid for long-term assets; NVIDIA also deducts related principal payments. SMIC uses consolidated RMB figures. Historical materials are for research only.'}</small></article>
 <article><h3>{zh?'证券明细':'Security Details'} · {industry?t(industry):(zh?'全部行业':'All Industries')}　{rows.length} {zh?'只':'names'}</h3>
 <button className="soft" onClick={()=>map(industry)}>{industry?t(industry):(zh?'查看':'View')}{zh?'产业链图谱':' Industry Map'} →</button>
 <input placeholder={zh?'代码、名称或扩展池':'Ticker, name, or extended pool'} value={query} onChange={e=>search(e.target.value)}/>
 <select aria-label={zh?'三个月市场':'Three-month market'} value={market} onChange={e=>scope(e.target.value)}><option value="">{zh?'三地市场':'All Three Markets'}</option>{Object.entries(markets).map(([k,n])=><option key={k} value={k}>{t(n)}</option>)}</select>
 <button className="soft" onClick={()=>{choose('');search('');scope('')}}>{t('清除筛选')}</button>
 <div className="scroll qtable"><table><thead><tr><th>{t('证券')}</th><th>{t('市场')}</th><th>{zh?'行业':'Industry'}</th><th>{zh?'期末价':'Closing Price'}</th>{Object.entries(columns).map(([k,v])=><th key={k}>{t(v)}</th>)}<th>{zh?'年化波动':'Annualized Volatility'}</th></tr></thead>
 <tbody>{rows.map(r=><tr key={r.t}><td><button className="textlink" onClick={()=>openFile(r.t)}>{r.t}　{t(r.n)}</button></td><td>{t(markets[r.m])}</td><td>{t(r.sector)}</td><td><Price code={r.t} currency={r.m} day={p.end} price={r.end}>{r.end.toFixed(3)}</Price></td>{(Object.keys(columns) as (keyof Stats)[]).map(k=><td key={k} className={tone(r[k])}>{k==='excess'?r[k].toFixed(2):pct(r[k])}</td>)}<td>{r.vol.toFixed(1)}%</td></tr>)}</tbody></table></div>
 {!rows.length&&<p>{zh?'没有符合条件的记录。':'No matching records.'}</p>}
 <details><summary>{zh?'核对记录与缺口':'Verification Record & Gaps'} · {p.id.slice(0,12)}</summary><p>{zh?'Yahoo Finance 日线，沪深 300 与交叉核对来自腾讯。波动率按日收益样本标准差乘以 √252。':'Yahoo Finance daily prices; CSI 300 and cross-checks from Tencent. Volatility is the sample standard deviation of daily returns multiplied by √252.'}</p>{p.notes.map(n=><p key={n.join()}>{n.map(t).join('　')}</p>)}{Object.entries(p.errors).map(([k,v])=><p key={k}>{k}　{t(v)}</p>)}</details>
 </article></div>
}
