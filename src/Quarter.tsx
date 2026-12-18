import {Price} from './Quote'
import React,{useEffect,useState} from 'react'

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
 const order=Object.entries(p.sectors).sort((a,b)=>b[1].excess-a[1].excess)
 const [name,top]=order[0]
 return <button className="quarterlink" onClick={open}>
 <b>近三个月　{p.start} — {p.end}</b>
 <span>{p.rows.filter(r=>r.ret>0).length} / {p.rows.length} 只上涨　·　{name}相对领先，基准差中位数 {top.excess.toFixed(2)} 个百分点</span>
 <b>查看行业与现金流 ›</b></button>
}
export function Quarter({p,openFile,map}:{p:Panel,map:(s:string)=>void,openFile:(t:string)=>void}){
 const [industry,choose]=useState(''),[market,scope]=useState(''),[query,search]=useState('')
 const [sort,order]=useState<keyof Stats>('excess')
 const ranked=Object.entries(p.sectors).sort((a,b)=>b[1][sort]-a[1][sort])
 const rows=p.rows.filter(x=>(!industry||x.sector===industry)&&(!market||x.m===market)&&[x.t,x.n,x.track].join(' ').toLowerCase().includes(query.trim().toLowerCase())).sort((a,b)=>b[sort]-a[sort])
 const width=Math.max(1,...ranked.map(([,g])=>Math.abs(g[sort])))
 return <div className="quarter">
 <article><div className="line"><h3>三个月观察窗　<small>{p.start} 至 {p.end}</small></h3>
 <select aria-label="行业排序" value={sort} onChange={e=>order(e.target.value as keyof Stats)}>{Object.entries(columns).map(([k,v])=><option value={k} key={k}>{v}中位数</option>)}</select></div>
 <small>三地已收盘的共同日期 · {p.rows.length} / {p.total} 只入选 · 点击行业筛选下方明细</small>
 <div className="bench">{Object.entries(p.markets).map(([m,g])=><div key={m}><small>{markets[m]}　{g.up} / {g.count} 只上涨</small><b className={tone(g.ret)}>{pct(g.ret)}</b>{g.benchmark.name} {pct(g.benchmark.ret)}</div>)}</div>
 <div className="sectorgrid">{ranked.map(([s,g])=><button key={s} aria-pressed={industry===s} onClick={()=>choose(industry===s?'':s)}>
 <span>{s} <small>{g.count}</small></span>
 <span className="qaxis"><span style={{width:Math.abs(g[sort])/width*49+'%',left:g[sort]<0?'auto':'50%',right:g[sort]<0?'50%':'auto',background:g[sort]<0?'var(--fall)':'var(--rise)'}}/></span>
 <b className={tone(g[sort])}>{sort==='excess'?g.excess.toFixed(2):pct(g[sort])}</b></button>)}</div>
 <small>使用各市场原币收盘价，未计股息、汇兑与成本。基准差为逐只减去当地指数涨跌幅，单位为百分点。样本为当前观察名单，含同一公司不同上市证券。</small>
 </article>
 <article><h3>公司现金流　<small>财年前九个月 · 同比 · 金额单位为亿</small></h3>
 {Object.values(p.cash).map(c=><details key={c.t}><summary>{p.rows.find(x=>x.t===c.t)?.n||c.t}　{c.period}　滚动四季自由现金流 {c.ttm.toFixed(2)} 亿{c.unit}</summary>
 <p>营收 {pct(c.revenueGrowth)}，归母净利润 {pct(c.profitGrowth)}，经营现金净额 {pct(c.cfoGrowth)}。经营现金净额占合并净利润由 {c.priorConversion.toFixed(1)}% 变为 {c.conversion.toFixed(1)}%。前九个月自由现金流 {c.fcf.toFixed(2)} 亿{c.unit}。</p>
 {c.implied&&<p>用滚动四季现金流除以前九个月摊薄加权股数，每股约 {c.base?.toFixed(2)} 美元。按期末价 {c.price?.toFixed(2)} 美元、永续增长 3% 反推五年年化增速，{c.implied.map(a=>a.rate+'% 折现下约 '+a.growth.toFixed(1)+'%').join('，')}。未调整净现金、股权投资和未来稀释，仅为情景测算。</p>}
 <p>{c.thesis}　<a href={c.report} target="_blank" rel="noreferrer">季报</a> · <a href={c.annual} target="_blank" rel="noreferrer">年报</a></p></details>)}
 {!Object.keys(p.cash).length&&<p>财报待人工复核。</p>}
 <small>经营现金净额减购建长期资产现金支出，英伟达另扣相关本金支付。中芯国际按人民币合并口径。历史资料只供研究。</small></article>
 <article><h3>证券明细 · {industry||'全部行业'}　{rows.length} 只</h3>
 <button className="soft" onClick={()=>map(industry)}>{industry||'查看'}产业链图谱 →</button>
 <input placeholder="代码、名称或扩展池"  value={query} onChange={e=>search(e.target.value)}/>
 <select aria-label="三个月市场" value={market} onChange={e=>scope(e.target.value)}><option value="">三地市场</option>{Object.entries(markets).map(([k,n])=><option key={k} value={k}>{n}</option>)}</select>
 <button className="soft" onClick={()=>{choose('');search('');scope('')}}>清除筛选</button>
 <div className="scroll qtable"><table><thead><tr><th>证券</th><th>市场</th><th>行业</th><th>期末价</th>{Object.entries(columns).map(([k,v])=><th key={k}>{v}</th>)}<th>年化波动</th></tr></thead>
 <tbody>{rows.map(r=><tr key={r.t}><td><button className="textlink" onClick={()=>openFile(r.t)}>{r.t}　{r.n}</button></td><td>{markets[r.m]}</td><td>{r.sector}</td><td><Price code={r.t} currency={r.m} day={p.end} price={r.end}>{r.end.toFixed(3)}</Price></td>{(Object.keys(columns) as (keyof Stats)[]).map(k=><td key={k} className={tone(r[k])}>{k==='excess'?r[k].toFixed(2):pct(r[k])}</td>)}<td>{r.vol.toFixed(1)}%</td></tr>)}</tbody></table></div>
 {!rows.length&&<p>没有符合条件的记录。</p>}
 <details><summary>核对记录与缺口 · {p.id.slice(0,12)}</summary><p>Yahoo Finance 日线，沪深 300 与交叉核对来自腾讯。波动率按日收益样本标准差乘以 √252。</p>{p.notes.map(n=><p key={n.join()}>{n.join('　')}</p>)}{Object.entries(p.errors).map(([k,v])=><p key={k}>{k}　{v}</p>)}</details>
 </article></div>
}
