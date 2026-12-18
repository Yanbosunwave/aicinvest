import {Price} from './Quote'
import React,{useEffect,useRef,useState} from 'react'
import './valuation.css'

const decisions=['可考虑买入','等待','暂不买','资料不足']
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

export function localValueAnswer(data:any,q:string){
 if(!/估值|盈利预测|能买|买入|高估|低估|便宜|贵不贵|值得买|能买吗|DCF/i.test(q))return ''
 if(!data||stale(data))return '估值快照缺失或已过期，请先更新。'
 const hits=data.rows.filter((x:any)=>q.includes(x.n)||new RegExp('(^|[^a-z0-9])'+x.t+'([^a-z0-9]|$)','i').test(q))
 const sector=data.rows.filter((x:any)=>q.includes(x.sector))
 const pool=sector.length?sector:data.rows
 const summary=decisions.map(d=>d+' '+pool.filter((x:any)=>x.decision===d).length+' 只').join('，')
 const tag=/高估/.test(q)?'偏高':/低估|便宜/.test(q)?'偏低':''
 const rows=hits.length?hits:pool.filter((x:any)=>tag?x.tag===tag:/不能买|不买/.test(q)?x.decision==='暂不买':decisions.slice(0,2).includes(x.decision))
 return [data.end+' 收盘 · 估值研究，仅供复核。'+(hits.length?'':summary),
  ...rows.slice(0,6).map((x:any)=>x.n+' '+x.t+'　'+x.decision+'。'+(x.scenarios?'收盘 '+money(x.price)+'，基准 '+money(x.scenarios[1].value)+' '+x.currency+'。':'')+
   (x.earnings?'首年预测归母 '+yi(x.earnings[0].net)+' 亿 '+x.unit+'。':'')+x.reason),
  '详见「估值与盈利预测」中的三种情景与数据缺口。'].join('\n')
}

function Detail({r,open,day}:{day:string,r:any,open:(t:string)=>void}){
 const [scenario,choose]=useState(1)
 const b=r.base,s=r.scenarios?.[scenario],mid=r.scenarios?.[1]
 const marks=[...(r.scenarios||[]).map((v:any)=>v.value),r.price].filter(v=>v!=null)
 const scale=Math.max(...marks,1)
 const yf='https://finance.yahoo.com/quote/'+encodeURIComponent(r.symbol)+'/'
 return <article className="vdetail">
 <div className="vrow"><div><small>{r.t}　/　{r.sector}　/　{r.currency}</small><h2>{r.n}　<span>{r.decision}</span></h2></div>
 <button className="soft" onClick={()=>open(r.t)}>公司档案 ↗</button></div>
 <p className="vrule">{r.reason}</p>
 {mid&&<>
 <div className="vrow"><h3>每股价值　<small>{r.currency}</small></h3><strong>收盘 <Price code={r.t} day={day} price={r.price} currency={r.m}>{money(r.price)}</Price></strong></div>
 <div className="vrange">{r.scenarios.map((v:any,i:number)=><button key={v.name} onClick={()=>choose(i)} aria-pressed={scenario===i}>
 <span>{v.name}</span><div><i style={{width:100*v.value/scale+'%'}}/><b style={{left:100*r.price/scale+'%'}}/></div><span>{money(v.value)}</span></button>)}</div>
 <small>竖线为股价，横条为估值。切换情景查看下方预测。空值表示持续经营模型不适用。</small>
 <div className="vfacts"><div><small>基准安全边际</small><b>{pct(r.mos)}</b></div><div><small>基准价值 × 75%</small><b>{money(r.threshold)}</b></div><div><small>现价隐含营业利润率</small><b>{pct(r.requiredMargin)}</b></div></div>
 <p>基准营业利润率 {pct(b.target)}。若回到近 {b.history} 个财年中位数 {pct(b.opHist)}，其他基准假设不变，{r.cycle==null?'模型无法支持正的持续经营估值。':'每股价值为 '+money(r.cycle)+' '+r.currency+'。'}</p>
 </>}
 {b&&<>
 <h3>{s?s.name+'预测 · 五年':'盈利试算 · 暂缓估值'}　<small>金额为亿 {r.unit}，每股为 {r.currency}</small></h3>
 <small>滚动期截至 {r.period}（数据商月末口径）。第 1 年从该期末起算，属于模型假设。</small>
 <div className="scroll"><table><thead><tr><th>期间</th><th>营收</th><th>归母</th>{s&&<><th>每股盈利</th><th>FCFF</th></>}</tr></thead>
 <tbody><tr><td>近 12 个月</td><td>{yi(b.sales)}</td><td>{yi(b.profit)}</td>{s&&<><td>—</td><td>—</td></>}</tr>
 {(s?.years||r.earnings).map((y:any,i:number)=><tr key={i}><td>第 {i+1} 年</td><td>{yi(y.sales)}</td><td>{yi(y.net)}</td>{s&&<><td>{money(y.eps)}</td><td>{yi(y.fcff)}</td></>}</tr>)}</tbody></table></div>
 <p>近十二个月自由现金流 {yi(b.fcf)} 亿 {r.unit}，近 {b.history} 个财年有 {b.profitable} 年为正。历史自由现金流按数据商经营现金流减资本开支，预测 FCFF 按税后经营利润减净再投资。</p>
 {s&&<details><summary>查看增长、再投资、折现与股本</summary>
 <p>首年增长 {pct(s.growth)}，营业利润率 {pct(s.margin)}，税率 {pct(b.tax)}{b.taxDefault?'（假设）':''}。第 1 年税后营业利润 {yi(s.years[0].nopat)}，净再投资 {yi(s.years[0].reinvest)} 亿 {r.unit}。投入资本周转 {money(b.turnover)} 倍，净再投资强度 {pct(b.intensity)}。</p>
 <p>折现率 {pct(s.rate)}，永续增长 {pct(s.g)}，稳态资本回报率 {pct(b.roic)}。前五年现值 {yi(s.pv)}，终值现值 {yi(s.tv)}，企业价值 {yi(s.ev)} 亿 {r.unit}。</p>
 <p>资产负债表 {r.balance}。加现金{!b.cashOnly?'及短期投资':''} {yi(b.cash)}，减债务 {yi(b.debt)}、少数股东权益 {yi(b.nci)}、优先股 {b.preferred==null?'未单列，未另扣':yi(b.preferred)}。股权价值 {yi(s.equity)} 亿 {r.unit}。</p>
 <p>股数 {yi(b.shares)} 亿股{b.filing?'（当季摊薄加权平均股数）':'（普通股近似，未预测稀释）'}，拆股因子 {b.factor}，每份对应 {b.adr} 股。1 {r.unit} 折 {b.fx.toFixed(5)} {r.currency}。</p>
 <p>只改变基准折现率。{r.sensitivity.map((v:any,i:number)=>pct(b.wacc+(i-1)/100)+' → '+money(v)).join('　')}</p>
 </details>}
 </>}
 <h3>下次核实</h3><p>{r.question}</p>
 <div className="vlinks"><a href={yf+'financials/'} target="_blank" rel="noreferrer">损益表 ↗</a>
 <a href={yf+'cash-flow/'} target="_blank" rel="noreferrer">现金流量表 ↗</a><a href={yf+'balance-sheet/'} target="_blank" rel="noreferrer">资产负债表 ↗</a>
 {b?.filing&&<a href="https://investor.nvidia.com/files/doc_financials/2027/Q327/Supplemental-Financial-Information-NVDA-2027-Q3.pdf" target="_blank" rel="noreferrer">英伟达补充披露 ↗</a>}
 {r.t==='SNDK'&&<a href="https://investor.sandisk.com/news-releases/news-release-details/sandisk-reports-fiscal-first-quarter-2027-financial-results" target="_blank" rel="noreferrer">拆股公告 ↗</a>}
 </div>
 </article>
}

export function Valuation({data,demo,target,open}:any){
 const [key,pick]=useState(target),[status,filter]=useState(''),[query,search]=useState(''),[band,group]=useState('')
 const detail=useRef<HTMLDivElement>(null)
 const list=useRef<HTMLDivElement>(null)
 if(demo)return <article>演练使用合成行情。请切换至实测行情查看真实公司估值。</article>
 if(!data)return <article>等待估值快照。先更新三个月行情和档案，再运行 python launch.py --valuation。</article>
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
 <div className="vrow"><h3>估值研究部　<small>按证券展示 · {data.end} 同步收盘</small></h3><small>更新 {data.at.slice(0,16).replace('T',' ')}　{data.id.slice(0,10)}</small></div>
 {stale(data)&&<article>历史快照已过期，以下判断仅供回顾。请更新后再作决定。</article>}
 <div className="vfilters">{['',...decisions].map(d=><button key={d} aria-pressed={status===d} onClick={()=>change(d)}>{d||'全池'}<b>{count(d)}</b></button>)}</div>
 <small>基准可估 {rows.filter((x:any)=>x.scenarios?.[1].value!=null).length} 只　·　模型不适用 {rows.filter((x:any)=>x.tag==='不适用').length} 只　·　资料不足 {count('资料不足')} 只</small>
 <details className="vmethod"><summary>怎样判断能否买入？　五年企业自由现金流折现 · 仅供研究，不触发交易</summary>
 <p>安全边际 = 1 − 股价 ÷ 基准价值。至少 25% 标记偏低，高出基准 15% 以上或超过乐观情景标记偏高。候选还须通过谨慎估值和历史利润率压力测试，近三年及滚动期现金流为正，现金转化至少 60%，增长为正且资料齐全。暂不买针对新增仓位。</p>
 <p>前两年收入增长取近期年化增长、历史复合增长及 3% 长期锚的 45% / 35% / 20%，限制在 −10% 至 22%。利润率取滚动期 60% 和近三年中位数 40%。净利润率不高于税后营业利润率。第三年起增长向稳态收敛。</p>
 <p>净再投资取新增收入所需资本和逐年回落的历史投入强度两者较高值。基准资本成本假设 10%，经营亏损或现金流记录不足时为 12%，永续增长 2.5%。这些是筛选参数，未逐家估计市场资本成本。现价隐含利润率只反推一个变量。</p></details>
 <div className="vgrid">
 <article className="vlist"><div className="vrow">
 <input aria-label="估值搜索" placeholder="查公司、代码或行业" value={query} onChange={e=>{pick('');search(e.target.value);list.current?.scrollTo(0,0)}}/>
 <select aria-label="估值区间" value={band} onChange={e=>{group(e.target.value);pick('');list.current?.scrollTo(0,0)}}><option value="">全部估值</option>{['偏低','区间内','偏高','不适用','待核'].map(x=><option key={x}>{x}</option>)}</select></div>
 <div className="vrow"><small>匹配 {filtered.length} 只　·　每股按交易币种</small><button className="textlink" onClick={()=>change('')}>重置</button></div>
 <div className="vscroll" ref={list}><table><thead><tr><th>公司</th><th>收盘</th><th>基准</th><th>判断</th></tr></thead>
 <tbody>{filtered.map((x:any)=><tr key={x.t} data-value={x.t} onClick={()=>select(x.t)} aria-selected={r?.t===x.t}>
 <td><button className="textlink">{x.n}</button><small>{x.t}　{x.currency}</small></td><td><Price code={x.t} day={data.end} price={x.price} currency={x.m}>{money(x.price)}</Price></td><td>{money(x.scenarios?.[1].value)}</td>
 <td>{x.decision}<small>{x.tag}</small></td></tr>)}</tbody></table></div></article>
 <div ref={detail}>{r?<Detail day={data.end} key={r.t} r={r} open={open}/>:<article>{status==='可考虑买入'?'本轮没有公司通过全部检查。可以查看「等待」了解还缺哪些条件。':'没有匹配结果，请重置筛选。'}</article>}</div>
 </div></div>
}
