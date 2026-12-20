import React,{useEffect,useState} from 'react'
import catalog from './catalog.json'
import chains from './chains.json'
import highlights from './highlights.json'
import './chains.css'
import {useI18n} from './i18n'

type Story={source:string,kind:string,title:string,date:string,url:string,sectors:string[],body?:string,watch?:string,links?:(string|number)[][]}
type Feed={at:string,status:Record<string,{ok:boolean}>,items:Story[]}
const directory=new Map(catalog.map(s=>[s.t,s]))
const featured:Story[]=highlights
const canonical=(url:string)=>url.split('?')[0].replace(/\/+$/,'')
const originals=new Set(featured.map(x=>canonical(x.url)))
const graph=(id:string)=>chains.find(g=>g.id===id)||chains[0]
const size=(n:number)=>String(n).padStart(2,'0')
type Route={sector:string,node:number}
type Props={selection:Route,map:(s:string,i:number)=>void,news:(s:string)=>void,open:(t:string)=>void,lib:boolean,demo:boolean}

function useResources(){
 const [feed,update]=useState<Feed>()
 useEffect(()=>{
  let active=true
  async function get(){
   try{
    const r=await fetch('/resources.json',{cache:'no-store'})
    if(!r.ok)return
    const f=await r.json()
    if(active&&Array.isArray(f?.items)&&f.status)update(f)
   }catch{/* Offline access to curated releases remains available. */}
  }
  get()
  const id=setInterval(get,300000)
  return ()=>{active=false;clearInterval(id)}
 },[])
 return feed
}

export function nodeFor(sector:string,t:string){
 return Math.max(0,graph(sector).nodes.findIndex(n=>n.tickers.includes(t)))
}

function SectorTabs({id,change,all=false}:{id:string,change:(s:string)=>void,all?:boolean}){
 const {lang,t}=useI18n()
 return <div className="ctabs">{[...(all?['']:[]),...chains.map(g=>g.id)].map(s=>
 <button key={s} aria-pressed={id===s} onClick={()=>change(s)}>{s?t(s):(lang==='zh'?'全部行业':'All Industries')}</button>)}</div>
}

function StoryRow({x,map,sector,original=false}:{x:Story,map:Props['map'],sector:string,original?:boolean}){
 const {lang,t}=useI18n(),zh=lang==='zh',raw=original&&!zh
 const link=x.links?.find(([k])=>k===sector)||x.links?.[0]
 return <div className="story" data-original-text={raw?'feed':undefined}>
 <div className="cflex"><small><time>{x.date}</time>　{raw?(zh?'':'Original source · '):''}{t(x.source)}</small><small className="ctype">{raw?(zh?'':'Original headline · '):''}{t(x.kind)}</small></div>
 <h3><a href={x.url} target="_blank" rel="noreferrer">{raw?x.title:t(x.title)} ↗</a></h3>
 {x.body&&<p>{raw?x.body:t(x.body)}</p>}
 {x.watch&&<p className="watchpoint"><b>{zh?'研究问题　':'Research Question　'}</b>{raw?x.watch:t(x.watch)}</p>}
 <div className="cflex"><small>{x.sectors.map(t).join(' · ')}</small>
 {link?<button className="textlink" onClick={()=>map(String(link[0]),Number(link[1]))}>{t(graph(String(link[0])).nodes[Number(link[1])].name)} →</button>:
 <button className="textlink" onClick={()=>map(sector||x.sectors[0],0)}>{zh?'查看产业链 →':'View Industry Map →'}</button>}</div>
 </div>
}

function Library({selection,map,feed,auto}:{selection:Route,map:Props['map'],feed?:Feed,auto:Story[]}){
 const {lang}=useI18n(),zh=lang==='zh'
 const [sector,setSector]=useState(selection.sector),[kind,filter]=useState(''),[q,search]=useState('')
 const [period,range]=useState(0),[tab,mode]=useState('精选解读'),[limit,more]=useState(12)
 const query=q.toLowerCase().trim()
 const today=Date.parse(new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Shanghai'}))
 const select=(list:Story[])=>list.filter(x=>(!sector||x.sectors.includes(sector))&&(!kind||x.kind===kind)&&
 (!period||today-Date.parse(x.date)<period*86400000)&&[x.title,x.body,x.watch,x.source,x.kind,...x.sectors].some(v=>v?.toLowerCase().includes(query)))
 const sets={'精选解读':select(featured),'订阅线索':select(auto)}
 const rows=sets[tab]
 const statuses=Object.entries(feed?.status||{})
 const failed=statuses.filter(([,s])=>!s.ok)
 const reset=()=>{setSector('');filter('');search('');range(0);more(12)}
 return <div className="chainlab">
 <div className="cflex"><h3>{zh?'行业事件与研究进展':'Industry Events & Research Progress'}</h3>
 <button className="soft" onClick={()=>map(sector||chains[0].id,0)}>{zh?'打开产业链图谱 →':'Open Industry Map →'}</button></div>
 <SectorTabs id={sector} all change={s=>{setSector(s);more(12)}}/>
 <article className="library">
 <div className="cflex"><div className="ctoggle">{Object.entries(sets).map(([label,x])=>
 <button aria-pressed={tab===label} key={label} onClick={()=>{mode(label);more(12)}}>{label==='精选解读'?(zh?label:'Curated Analysis'):(zh?label:'Feed Leads')}　{x.length}</button>)}</div>
 <small>{feed?(zh?'订阅采集 ':'Feed collected ')+feed.at.slice(0,16).replace('T',' ')+' · '+(statuses.length-failed.length)+'/'+statuses.length+(zh?' 个来源可用':' sources available'):(zh?'订阅尚未更新，可离线查看精选':'Feed not updated; curated items remain available offline')}</small></div>
 <div className="ctools">
 <input aria-label={zh?'搜索资源':'Search resources'} placeholder={zh?'搜索主题、机构、关键词，如 复旦、HBM':'Search topic, institution, or keyword, such as HBM'} value={q} onChange={e=>{search(e.target.value);more(12)}}/>
 <select aria-label={zh?'成果类别':'Resource category'} value={kind} onChange={e=>{filter(e.target.value);more(12)}}><option value="">{zh?'全部类别':'All Categories'}</option>
 {[['高校成果','Academic Research'],['研发创新','R&D and Innovation'],['企业动态','Company News'],['行业报道','Industry News']].map(([v,en])=><option key={v} value={v}>{zh?v:en}</option>)}</select>
 <select aria-label={zh?'发布时间':'Publication date'} value={period} onChange={e=>{range(Number(e.target.value));more(12)}}><option value={0}>{zh?'全部日期':'All Dates'}</option>
 {[7,30,90].map(n=><option value={n} key={n}>{zh?'近 '+n+' 天':'Last '+n+' days'}</option>)}</select>
 <button className="textlink" onClick={reset}>{zh?'重置':'Reset'}</button></div>
 <small>{tab==='精选解读'?(zh?'按来源发布日期排序。标题直达原文，下方研究问题供进一步核实。':'Sorted by source publication date. Titles link to originals; research questions require further verification.'):(zh?'公开订阅按原始标题自动归类，可能误分。保留近 90 天的线索，不计入盈利预测。':'Public feeds are categorized automatically from original titles and may be misclassified. Leads are retained for 90 days and excluded from earnings forecasts.')}
 {failed.length>0?(zh?' 当前未更新 ':' Not updated: ')+failed.map(([s])=>s).join(zh?'、':', ')+(zh?'，保留旧记录。':'; previous records retained.'):''}</small>
 <div className="newsgrid">{rows.slice(0,limit).map((x:Story)=><StoryRow key={x.url} x={x} sector={sector} map={map} original={tab==='订阅线索'}/>)}</div>
 {!rows.length&&<p>{zh?'当前筛选没有匹配条目。请切换上方栏目，或重置筛选。':'No items match. Switch tabs or reset the filters.'}</p>}
 {rows.length>limit&&<button className="soft" onClick={()=>more(limit+12)}>{zh?'再看 ':'Show '} {Math.min(12,rows.length-limit)} {zh?' 条':' more'}</button>}
 </article></div>
}

function Wires({edges,active}:{edges:number[][],active:number}){
 return <svg className="wires" viewBox="0 0 1000 256" preserveAspectRatio="none" aria-hidden="true">
 {edges.map(([from,to])=>{
  const x=280+Math.floor(from/2)*360,y=from%2?196:60,end=to%2?196:60
  return <g key={from+'-'+to} className={from===active||to===active?'lit':''}>
  <path d={'M'+x+','+y+' C'+(x+38)+','+y+' '+(x+40)+','+end+' '+(x+76)+','+end}/>
  <path d={'M'+(x+69)+','+(end-5)+' l7,5 -7,5'}/></g>
 })}</svg>
}

export function ChainDesk(props:Props){
 const {lang,t}=useI18n(),zh=lang==='zh'
 const {selection,map,news,open,demo}=props
 const feed=useResources()
 const auto=(feed?.items||[]).filter(x=>x.url.startsWith('https://')&&!originals.has(canonical(x.url)))
 if(props.lib)return <Library selection={selection} feed={feed} auto={auto} map={map}/>
 const g=graph(selection.sector),index=selection.node
 const node=g.nodes[index]
 const related=new Set(g.edges.filter(e=>e.includes(index)).flat())
 const articles=featured.filter(x=>x.sectors.includes(g.id))
 const specific=articles.filter(x=>x.links?.some(([k,i])=>k===g.id&&i===index))
 const companies=new Set(g.nodes.flatMap(a=>a.tickers.map(t=>directory.get(t)!.n)))
 const jump=(i:number)=>map(g.id,i)
 return <div className="chainlab">
 <SectorTabs id={g.id} change={s=>map(s,0)}/>
 <article className="mapframe">
 <div className="cflex"><h2>{t(g.title)}</h2><button className="soft" onClick={()=>news(g.id)}>{zh?'信息资源库':'Research Library'} · {articles.length} {zh?'条精选':'curated items'} ↗</button></div>
 <p>{t(g.summary)}</p>
 <div className="stageheads">{g.stages.map((s,i)=><small key={s}>0{i+1}　{t(s)}</small>)}</div>
 <div className="chainmap">
 <Wires edges={g.edges} active={index}/>
 {g.nodes.map((n,i)=><React.Fragment key={n.name}>
 {i%2===0&&<small className="mstage">0{1+i/2}　{t(g.stages[i/2])}</small>}
 <button data-node={i} aria-pressed={i===index} className={related.has(i)?'neighbor':''} onClick={()=>{jump(i);if(window.innerWidth<=760)requestAnimationFrame(()=>document.querySelector('.nodeinfo')?.scrollIntoView({block:'nearest'}))}}>
 <span><b>{t(n.name)}</b><i>{size(i+1)}</i></span>
 <small>{[...new Set(n.tickers.map(t=>directory.get(t)!.n))].slice(0,2).map(t).join(' · ')}</small>
 <em>{t(n.metric)}</em></button>
 </React.Fragment>)}</div>
 <small>{zh?'跨行业示例共':'Cross-industry examples include'} {companies.size} {zh?'家公司。箭头表示环节间的投入与用途，不能据此认定企业间存在供货合同。':'companies. Arrows explain inputs and uses between stages; they do not establish supply contracts between companies.'}</small>
 </article>
 <div className="clower"><article className="nodeinfo">
 <small>{t(g.id)}　/　{size(index+1)}</small><h2>{t(node.name)}</h2>
 <p>{t(node.desc)}</p><p><b>{zh?'看什么　':'What to Check　'}</b>{t(node.metric)}</p>
 <div className="cpeers">{g.edges.filter(e=>e.includes(index)).map(([a,b])=><button className="textlink" key={a+'-'+b} onClick={()=>jump(a===index?b:a)}>{a===index?(zh?'流向 ':'Flows to '):(zh?'来自 ':'From ')}{t(g.nodes[a===index?b:a].name)}</button>)}</div>
 <h3>{zh?'研究池公司':'Research Universe'}　<small>{demo?(zh?'切换实测模式可打开档案':'Switch to Live Market to open profiles'):(zh?'点击查看公司档案':'Select a company to open its profile')}</small></h3>
 {node.tickers.map(ticker=>{const item=directory.get(ticker)!;return <button className="cticker" key={ticker} disabled={demo} onClick={()=>open(ticker)}><b>{t(item.n)}</b><small>{t(item.angle)}</small><em>{ticker} ↗</em></button>})}
 </article>
 <article><div className="cflex"><h3>{specific.length?(zh?'环节动态':'Stage Updates'):(zh?'行业动态':'Industry Updates')}</h3><button className="textlink" onClick={()=>news(g.id)}>{zh?'全部资讯 →':'All Research →'}</button></div>
 {(specific.length?specific:articles).slice(0,2).map(x=><StoryRow key={x.url} x={x} sector={g.id} map={map}/>)}
 </article></div></div>
}
