import {Price} from './Quote'
import React,{useEffect,useRef,useState} from 'react'
import './valuation.css'
import {Language,translateText,useI18n} from './i18n'

const decisions=['可考虑买入','等待','暂不买','资料不足']
const decisionEn:Record<string,string>={'可考虑买入':'Buy Candidate','等待':'Wait','暂不买':'Do Not Buy','资料不足':'Insufficient Data','偏低':'Below Range','偏高':'Above Range'}
const money=(n?:number)=>n==null?'—':n.toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2})
const pct=(n?:number)=>n==null?'—':(100*n).toFixed(1)+'%'
const yi=(n?:number)=>n==null?'—':money(n/1e8)
const stale=(p:any)=>Date.now()-Date.parse(p.at)>36*3600000||Date.now()-Date.parse(p.end)>6*86400000

export function useValuation(){
 const [data,set]=useState<any>()
 useEffect(()=>{
  let alive=true
  async function load(){
   try{
    const r=await fetch('/valuation.json',{cache:'no-store'})
    if(!r.ok)return
    const p=await r.json()
    if(alive&&p?.rows?.length)set(p)
   }catch{/* Older servers may have no public valuation file yet. */}
  }
  load()
  const timer=setInterval(load,180000)
  return ()=>{alive=false;clearInterval(timer)}
 },[])
 return data
}

export function localValueAnswer(data:any,q:string,lang:Language='zh'){
 const zh=lang==='zh'
 if(!/估值|盈利预测|能买|买入|高估|低估|便宜|贵不贵|值得买|能买吗|DCF|valuation|earnings|buy|overvalued|undervalued|cheap|expensive/i.test(q))return ''
 if(!data||stale(data))return zh?'估值快照缺失或已过期，请先更新。':'The valuation snapshot is missing or stale. Update it first.'
 const hits=data.rows.filter((x:any)=>q.includes(x.n)||new RegExp('(^|[^a-z0-9])'+x.t+'([^a-z0-9]|$)','i').test(q))
 const sector=data.rows.filter((x:any)=>q.includes(x.sector))
 const pool=sector.length?sector:data.rows
 const summary=decisions.map(d=>(zh?d:decisionEn[d])+' '+pool.filter((x:any)=>x.decision===d).length+(zh?' 只':'')).join(zh?'，':', ')
 const tag=/高估|overvalued|expensive/i.test(q)?'偏高':/低估|便宜|undervalued|cheap/i.test(q)?'偏低':''
 const rows=hits.length?hits:pool.filter((x:any)=>tag?x.tag===tag:/不能买|不买|do not buy|don't buy/i.test(q)?x.decision==='暂不买':decisions.slice(0,2).includes(x.decision))
 return [data.end+(zh?' 收盘 · 估值研究，仅供复核。':' close · Valuation research for review only.')+(hits.length?'':summary),
  ...rows.slice(0,6).map((x:any)=>translateText(x.n,lang)+' '+x.t+'　'+(zh?x.decision:decisionEn[x.decision])+(zh?'。':'. ')+(x.scenarios?(zh?'收盘 ':'Close ')+money(x.price)+(zh?'，基准 ':'; base ')+money(x.scenarios[1].value)+' '+translateText(x.currency,lang)+(zh?'。':'. '):'')+
   (x.earnings?(zh?'首年预测归母 ':'Year 1 forecast net income ')+yi(x.earnings[0].net)+(zh?' 亿 ':'00m ')+translateText(x.unit,lang)+(zh?'。':'. '):'')+translateText(x.reason,lang)),
  zh?'详见「估值与盈利预测」中的三种情景与数据缺口。':'See Valuation & Earnings for the three scenarios and data gaps.'].join('\n')
}

function Detail({r,open,day}:{day:string,r:any,open:(t:string)=>void}){
 const {lang,t}=useI18n(),zh=lang==='zh'
 const [scenario,choose]=useState(1)
 const b=r.base,s=r.scenarios?.[scenario],mid=r.scenarios?.[1]
 const marks=[...(r.scenarios||[]).map((v:any)=>v.value),r.price].filter(v=>v!=null)
 const scale=Math.max(...marks,1)
 const yf='https://finance.yahoo.com/quote/'+encodeURIComponent(r.symbol)+'/'
 return <article className="vdetail">
 <div className="vrow"><div><small>{r.t}　/　{t(r.sector)}　/　{t(r.currency)}</small><h2>{t(r.n)}　<span>{t(r.decision)}</span></h2></div>
 <button className="soft" onClick={()=>open(r.t)}>{zh?'公司档案 ↗':'Company Profile ↗'}</button></div>
 <p className="vrule">{t(r.reason)}</p>
 {mid&&<>
 <div className="vrow"><h3>{zh?'每股价值':'Value per Share'}　<small>{t(r.currency)}</small></h3><strong>{zh?'收盘':'Close'} <Price code={r.t} day={day} price={r.price} currency={r.m}>{money(r.price)}</Price></strong></div>
 <div className="vrange">{r.scenarios.map((v:any,i:number)=><button key={v.name} onClick={()=>choose(i)} aria-pressed={scenario===i}>
 <span>{t(v.name)}</span><div><i style={{width:100*v.value/scale+'%'}}/><b style={{left:100*r.price/scale+'%'}}/></div><span>{money(v.value)}</span></button>)}</div>
 <small>{zh?'竖线为股价，横条为估值。切换情景查看下方预测。空值表示持续经营模型不适用。':'The vertical line marks the share price; bars show valuations. Select a scenario to view its forecast. Blank values mean the going-concern model is not applicable.'}</small>
 <div className="vfacts"><div><small>{zh?'基准安全边际':'Base Margin of Safety'}</small><b>{pct(r.mos)}</b></div><div><small>{zh?'基准价值 × 75%':'Base Value × 75%'}</small><b>{money(r.threshold)}</b></div><div><small>{zh?'现价隐含营业利润率':'Price-implied Operating Margin'}</small><b>{pct(r.requiredMargin)}</b></div></div>
 <p>{zh?'基准营业利润率':'Base operating margin'} {pct(b.target)}。{zh?'若回到近':'If it returns to the'} {b.history} {zh?'个财年中位数':'fiscal-year median of'} {pct(b.opHist)}{zh?'，其他基准假设不变，':' with other base assumptions unchanged, '}{r.cycle==null?(zh?'模型无法支持正的持续经营估值。':'the model cannot support a positive going-concern valuation.'):(zh?'每股价值为 ':'value per share is ')+money(r.cycle)+' '+t(r.currency)+(zh?'。':'.')}</p>
 </>}
 {b&&<>
 <h3>{s?t(s.name)+(zh?'预测 · 五年':' Forecast · Five Years'):(zh?'盈利试算 · 暂缓估值':'Earnings Scenario · Valuation Deferred')}　<small>{zh?'金额为亿':'Amounts in 100m'} {t(r.unit)}，{zh?'每股为':'per share in'} {t(r.currency)}</small></h3>
 <small>{zh?'滚动期截至':'Trailing period ends'} {r.period}{zh?'（数据商月末口径）。第 1 年从该期末起算，属于模型假设。':' (vendor month-end basis). Year 1 starts after that date and is a model assumption.'}</small>
 <div className="scroll"><table><thead><tr><th>{zh?'期间':'Period'}</th><th>{zh?'营收':'Revenue'}</th><th>{zh?'归母':'Net Income'}</th>{s&&<><th>{zh?'每股盈利':'EPS'}</th><th>FCFF</th></>}</tr></thead>
 <tbody><tr><td>{zh?'近 12 个月':'Last 12 Months'}</td><td>{yi(b.sales)}</td><td>{yi(b.profit)}</td>{s&&<><td>—</td><td>—</td></>}</tr>
 {(s?.years||r.earnings).map((y:any,i:number)=><tr key={i}><td>{zh?'第 '+(i+1)+' 年':'Year '+(i+1)}</td><td>{yi(y.sales)}</td><td>{yi(y.net)}</td>{s&&<><td>{money(y.eps)}</td><td>{yi(y.fcff)}</td></>}</tr>)}</tbody></table></div>
 <p>{zh?'近十二个月自由现金流':'Trailing twelve-month FCF'} {yi(b.fcf)} {zh?'亿':'00m'} {t(r.unit)}，{zh?'近':'positive in'} {b.profitable} {zh?'个财年有':'of the last'} {b.history} {zh?'年为正':'fiscal years'}。{zh?'历史自由现金流按数据商经营现金流减资本开支，预测 FCFF 按税后经营利润减净再投资。':'Historical FCF is vendor operating cash flow less capital expenditure. Forecast FCFF is NOPAT less net reinvestment.'}</p>
 {s&&<details><summary>{zh?'查看增长、再投资、折现与股本':'Growth, Reinvestment, Discounting & Share Count'}</summary>
 <p>{zh?'首年增长':'Year 1 growth'} {pct(s.growth)}，{zh?'营业利润率':'operating margin'} {pct(s.margin)}，{zh?'税率':'tax rate'} {pct(b.tax)}{b.taxDefault?(zh?'（假设）':' (assumed)'):''}。{zh?'第 1 年税后营业利润':'Year 1 NOPAT'} {yi(s.years[0].nopat)}，{zh?'净再投资':'net reinvestment'} {yi(s.years[0].reinvest)} {zh?'亿':'00m'} {t(r.unit)}。{zh?'投入资本周转':'Invested-capital turnover'} {money(b.turnover)}×，{zh?'净再投资强度':'net reinvestment intensity'} {pct(b.intensity)}。</p>
 <p>{zh?'折现率':'Discount rate'} {pct(s.rate)}，{zh?'永续增长':'perpetual growth'} {pct(s.g)}，{zh?'稳态资本回报率':'steady-state ROIC'} {pct(b.roic)}。{zh?'前五年现值':'PV of first five years'} {yi(s.pv)}，{zh?'终值现值':'PV of terminal value'} {yi(s.tv)}，{zh?'企业价值':'enterprise value'} {yi(s.ev)} {zh?'亿':'00m'} {t(r.unit)}。</p>
 <p>{zh?'资产负债表':'Balance sheet'} {r.balance}。{zh?'加现金':'Add cash'}{!b.cashOnly?(zh?'及短期投资':' and short-term investments'):''} {yi(b.cash)}，{zh?'减债务':'less debt'} {yi(b.debt)}、{zh?'少数股东权益':'noncontrolling interests'} {yi(b.nci)}、{zh?'优先股':'preferred stock'} {b.preferred==null?(zh?'未单列，未另扣':'not separately reported or deducted'):yi(b.preferred)}。{zh?'股权价值':'Equity value'} {yi(s.equity)} {zh?'亿':'00m'} {t(r.unit)}。</p>
 <p>{zh?'股数':'Shares'} {yi(b.shares)} {zh?'亿股':'00m'}{b.filing?(zh?'（当季摊薄加权平均股数）':' (quarterly diluted weighted average)'):(zh?'（普通股近似，未预测稀释）':' (common-share approximation; future dilution not forecast)')}，{zh?'拆股因子':'split factor'} {b.factor}，{zh?'每份对应':'shares per unit'} {b.adr}。1 {t(r.unit)} = {b.fx.toFixed(5)} {t(r.currency)}。</p>
 <p>{zh?'只改变基准折现率。':'Only the base discount rate changes. '}{r.sensitivity.map((v:any,i:number)=>pct(b.wacc+(i-1)/100)+' → '+money(v)).join('　')}</p>
 </details>}
 </>}
 <h3>{zh?'下次核实':'Next Verification'}</h3><p>{t(r.question)}</p>
 <div className="vlinks"><a href={yf+'financials/'} target="_blank" rel="noreferrer">{zh?'损益表 ↗':'Income Statement ↗'}</a>
 <a href={yf+'cash-flow/'} target="_blank" rel="noreferrer">{zh?'现金流量表 ↗':'Cash-flow Statement ↗'}</a><a href={yf+'balance-sheet/'} target="_blank" rel="noreferrer">{zh?'资产负债表 ↗':'Balance Sheet ↗'}</a>
 {b?.filing&&<a href="https://investor.nvidia.com/files/doc_financials/2027/Q327/Supplemental-Financial-Information-NVDA-2027-Q3.pdf" target="_blank" rel="noreferrer">{zh?'英伟达补充披露 ↗':'NVIDIA Supplemental Disclosure ↗'}</a>}
 {r.t==='SNDK'&&<a href="https://investor.sandisk.com/news-releases/news-release-details/sandisk-reports-fiscal-first-quarter-2027-financial-results" target="_blank" rel="noreferrer">{zh?'拆股公告 ↗':'Stock-split Announcement ↗'}</a>}
 </div>
 </article>
}

export function Valuation({data,demo,target,open}:any){
 const {lang,t}=useI18n(),zh=lang==='zh'
 const [key,pick]=useState(target),[status,filter]=useState(''),[query,search]=useState(''),[band,group]=useState('')
 const detail=useRef<HTMLDivElement>(null)
 const list=useRef<HTMLDivElement>(null)
 if(demo)return <article>{zh?'演练使用合成行情。请切换至实测行情查看真实公司估值。':'Rehearsal uses synthetic quotes. Switch to Live Market for company valuations.'}</article>
 if(!data)return <article>{zh?'等待估值快照。先更新三个月行情和档案，再运行 python launch.py --valuation。':'Awaiting a valuation snapshot. Update three-month prices and profiles, then run python launch.py --valuation.'}</article>
 const rows=data.rows
 const filtered=rows.filter((r:any)=>(!status||r.decision===status)&&(!band||r.tag===band)&&
    [r.t,r.n,r.sector,r.angle].some((s:string)=>s.toLowerCase().includes(query.trim().toLowerCase())))
 const r=filtered.find((x:any)=>x.t===key)||filtered.find((x:any)=>x.t===query.trim().toUpperCase())||filtered[0]
 const select=(t:string)=>{
  pick(t)
  if(window.innerWidth<=1150)detail.current?.scrollIntoView({block:'start'})
 }
 const change=(d:string)=>{filter(d);pick('');group('');search('');list.current?.scrollTo(0,0)}
 const count=(d:string)=>rows.filter((r:any)=>!d||r.decision===d).length
 return <div className="vdesk">
 <div className="vrow"><h3>{zh?'估值研究部':'Valuation Research'}　<small>{zh?'按证券展示':'By security'} · {data.end} {zh?'同步收盘':'synchronized close'}</small></h3><small>{zh?'更新':'Updated'} {data.at.slice(0,16).replace('T',' ')}　{data.id.slice(0,10)}</small></div>
 {stale(data)&&<article>{zh?'历史快照已过期，以下判断仅供回顾。请更新后再作决定。':'This historical snapshot is stale. Review only; update before making decisions.'}</article>}
 <div className="vfilters">{['',...decisions].map(d=><button key={d} aria-pressed={status===d} onClick={()=>change(d)}>{d?t(d):(zh?'全池':'All Securities')}<b>{count(d)}</b></button>)}</div>
 <small>{zh?'基准可估':'Base valuation available'} {rows.filter((x:any)=>x.scenarios?.[1].value!=null).length}　·　{zh?'模型不适用':'Model not applicable'} {rows.filter((x:any)=>x.tag==='不适用').length}　·　{t('资料不足')} {count('资料不足')}</small>
 <details className="vmethod"><summary>{zh?'怎样判断能否买入？　五年企业自由现金流折现 · 仅供研究，不触发交易':'How Are Buy Candidates Screened? Five-year FCFF DCF · Research only; no trades'}</summary>
 <p>{zh?'安全边际 = 1 − 股价 ÷ 基准价值。至少 25% 标记偏低，高出基准 15% 以上或超过乐观情景标记偏高。候选还须通过谨慎估值和历史利润率压力测试，近三年及滚动期现金流为正，现金转化至少 60%，增长为正且资料齐全。暂不买针对新增仓位。':'Margin of safety = 1 − price / base value. At least 25% is labeled below range; more than 15% above base or above the optimistic scenario is labeled above range. Candidates must also pass conservative valuation and historical-margin stress tests, have positive cash flow for the last three years and trailing period, cash conversion of at least 60%, positive growth, and complete data. Do Not Buy applies to new positions.'}</p>
 <p>{zh?'前两年收入增长取近期年化增长、历史复合增长及 3% 长期锚的 45% / 35% / 20%，限制在 −10% 至 22%。利润率取滚动期 60% 和近三年中位数 40%。净利润率不高于税后营业利润率。第三年起增长向稳态收敛。':'Revenue growth in the first two years weights recent annualized growth, historical compound growth, and a 3% long-term anchor at 45% / 35% / 20%, bounded between −10% and 22%. Margins weight the trailing period at 60% and the three-year median at 40%. Net margin cannot exceed after-tax operating margin. Growth converges toward steady state from Year 3.'}</p>
 <p>{zh?'净再投资取新增收入所需资本和逐年回落的历史投入强度两者较高值。基准资本成本假设 10%，经营亏损或现金流记录不足时为 12%，永续增长 2.5%。这些是筛选参数，未逐家估计市场资本成本。现价隐含利润率只反推一个变量。':'Net reinvestment is the higher of capital required for incremental revenue and declining historical investment intensity. Base cost of capital is 10%, or 12% for operating losses or insufficient cash-flow history; perpetual growth is 2.5%. These are screening parameters, not company-specific market costs of capital. Price-implied margin solves for one variable only.'}</p></details>
 <div className="vgrid">
 <article className="vlist"><div className="vrow">
 <input aria-label={zh?'估值搜索':'Valuation search'} placeholder={zh?'查公司、代码或行业':'Company, ticker, or industry'} value={query} onChange={e=>{pick('');search(e.target.value);list.current?.scrollTo(0,0)}}/>
 <select aria-label={zh?'估值区间':'Valuation range'} value={band} onChange={e=>{group(e.target.value);pick('');list.current?.scrollTo(0,0)}}><option value="">{zh?'全部估值':'All Valuations'}</option>{['偏低','区间内','偏高','不适用','待核'].map(x=><option key={x} value={x}>{t(x)}</option>)}</select></div>
 <div className="vrow"><small>{zh?'匹配':'Matches'} {filtered.length}　·　{zh?'每股按交易币种':'Per-share values use trading currency'}</small><button className="textlink" onClick={()=>change('')}>{zh?'重置':'Reset'}</button></div>
 <div className="vscroll" ref={list}><table><thead><tr><th>{zh?'公司':'Company'}</th><th>{zh?'收盘':'Close'}</th><th>{zh?'基准':'Base'}</th><th>{zh?'判断':'Assessment'}</th></tr></thead>
 <tbody>{filtered.map((x:any)=><tr key={x.t} data-value={x.t} onClick={()=>select(x.t)} aria-selected={r?.t===x.t}>
 <td><button className="textlink">{t(x.n)}</button><small>{x.t}　{t(x.currency)}</small></td><td><Price code={x.t} day={data.end} price={x.price} currency={x.m}>{money(x.price)}</Price></td><td>{money(x.scenarios?.[1].value)}</td>
 <td>{t(x.decision)}<small>{t(x.tag)}</small></td></tr>)}</tbody></table></div></article>
 <div ref={detail}>{r?<Detail day={data.end} key={r.t} r={r} open={open}/>:<article>{status==='可考虑买入'?(zh?'本轮没有公司通过全部检查。可以查看「等待」了解还缺哪些条件。':'No company passed every check this round. Review Wait to see the missing conditions.'):(zh?'没有匹配结果，请重置筛选。':'No matches. Reset the filters.')}</article>}</div>
 </div></div>
}
