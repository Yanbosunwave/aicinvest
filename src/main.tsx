import {ModelKeys} from './ModelKeys'
import {Operations} from './operations'
import React,{useState,useEffect,useRef} from 'react'
import {createRoot} from 'react-dom/client'
import * as ec from 'echarts'
import './style.css'
import './brief.css'
import './terminal.css'
import {ChainDesk} from './Industry'
import {Price,quoteDate} from './Quote'
import {Valuation,useValuation,localValueAnswer} from './Valuation'
import {Profiles} from './Profiles'
import {Quarter,PanelLink,usePanel} from './Quarter'
import {Sidebar,Icon} from './Terminal'
import {Briefing,Hearing,current,reviewStatus} from './Briefing'
const titles=['投资驾驶舱','科技雷达','行业研究','公司档案','投资委员会','风险管理','模拟交易','投资复盘','Agent 管理','估值与盈利预测','产业链图谱','信息资源库']
const market:any={A:'A 股',HK:'港股',US:'美股'}
const money=(v:number)=>v.toLocaleString('zh-CN',{maximumFractionDigits:2})
const color=(v:number)=>v>=0?'up':'down'
function Chart({options}:any){
 const ref=useRef<HTMLDivElement>(null)
 useEffect(()=>{const c=ec.init(ref.current,document.documentElement.dataset.theme=='night'?'dark':undefined);c.setOption({...options,backgroundColor:'transparent',animation:false});const resize=()=>c.resize();window.addEventListener('resize',resize);return()=>{window.removeEventListener('resize',resize);c.dispose()}},[options])
 return <div ref={ref} style={{height:270,width:'100%'}}/>
}
function App(){
 const [dark,theme]=useState(()=>localStorage.getItem('aic-style')!=='day')
 React.useLayoutEffect(()=>{
  document.documentElement.dataset.theme=dark?'night':'day'
  localStorage.setItem('aic-style',dark?'night':'day')
 },[dark])
 const panel=usePanel()
 const values=useValuation()
 const [route,setRoute]=useState({sector:'',node:0})
 function map(sector:string,node=0){setRoute({sector,node});go(10)}
 function news(sector:string){setRoute({sector,node:0});go(11)}
 const [company,chooseCompany]=useState('')
 function openFile(t:string){chooseCompany(t);go(3)}
 const [ticker,pick]=useState('')
 const [page,go]=useState(location.hash==='#models'?8:0),[d,set]=useState<any>(),[mode,change]=useState('live'),[filter,f]=useState(''),[msg,message]=useState(''),[show,toggle]=useState(false),[q,query]=useState(''),[answer,say]=useState(''),[scope,scopeTo]=useState(''),[pending,wait]=useState(false)
 const activeMode=useRef(mode)
 activeMode.current=mode
 useEffect(()=>{window.scrollTo(0,0)},[page])
 async function load(){let r=await fetch('/api/desk?mode='+mode);if(r.ok){const fresh=await r.json();if(activeMode.current===mode)set(fresh)}else message('读取失败，请刷新重试')}
 useEffect(()=>{load();let id=setInterval(load,8000);return()=>clearInterval(id)},[mode])
 async function post(url:string,obj:any){
 const r=await fetch('/api/'+url,{method:'POST',headers:{'Content-Type':'application/json','X-Desk':d.nonce},body:JSON.stringify(obj)})
 const v=await r.json(); if(!r.ok)throw Error(typeof v.detail=='string'?v.detail:'检查输入格式');return v}
 async function action(url:string,obj:any){wait(true);try{await post(url,obj);message(url=='run'||url=='resume'?'研究任务已提交，工作台会自动更新。':'决定已记录');await load()}catch(e){message(String(e))}finally{wait(false)}}
 if(!d)return <main>正在读取本地数据库… {msg}</main>
 const demo=mode=='demo',data=d.data,rows=data?current(data.snap):[],forward=!demo&&d.paper,b=forward?d.paper.books:d.books
 const age=Date.now()-Date.parse(data?.snap.at)
 const reviewOpen=age>=0&&age<=1200000
 const list=rows.filter((r:any)=>(!scope||scope==r.m)&&[r.t,r.n,r.s,r.pool].join(' ').toLowerCase().includes(filter.toLowerCase()))
 const table=(rs:any[])=><div className="scroll"><table><thead><tr>{['证券','市场','产业','价格 · 原币','涨跌幅','相对中位数','层级','行情日期'].map(x=><th key={x}>{x}</th>)}</tr></thead><tbody>{rs.map(r=><tr key={r.m+r.t}><td><button className="textlink" onClick={()=>openFile(r.t)}>{r.n}</button><small>{r.t}</small></td><td>{market[r.m]}</td><td>{r.s}</td><td><Price code={r.t} currency={r.m} day={demo?'合成演练':quoteDate(r)} price={r.p}>{r.p}</Price></td><td className={color(r.ch)}>{r.ch}%</td><td>{r.relative} pp</td><td>{r.pool}</td><td>{r.epoch?new Date(r.epoch*1000).toLocaleDateString('zh-CN',{timeZone:r.m=='US'?'America/New_York':'Asia/Shanghai'}):r.src}</td></tr>)}</tbody></table>{!rs.length&&<p>无匹配记录</p>}</div>
 const bars=d.sectors.map((s:string)=>{const group=rows.filter((r:any)=>r.s==s);return group.length?+(group.reduce((a:number,x:any)=>a+x.ch,0)/group.length).toFixed(2):null})
 const sectorChart=<Chart options={{grid:{left:98,right:38,top:5,bottom:26},tooltip:{trigger:'axis'},yAxis:{type:'category',data:d.sectors,inverse:true,axisTick:{show:false}},xAxis:{type:'value',axisLabel:{formatter:'{value}%'}},series:[{type:'bar',barWidth:14,data:bars.map((v:any)=>({value:v,itemStyle:{color:v>0?(dark?'#ff807a':'#b34e38'):(dark?'#42dfbc':'#107968')}}))}]}}/>
 const perf=<Chart options={{tooltip:{trigger:'axis'},legend:{data:['AI','CIO']},grid:{left:62,right:24,top:40,bottom:30},xAxis:{type:'category',data:b.AI.curve.map((_:any,i:number)=>'T+'+(i+1))},yAxis:{type:'value',scale:true},series:['AI','CIO'].map((n,i)=>({name:n,type:'line',showSymbol:false,data:b[n].curve.map((v:number)=>+(v-10000000).toFixed(2)),color:i?(dark?'#ffba62':'#ba7025'):(dark?'#59c3ff':'#167165')}))}}/>
 const sim=forward?<aside>实测模拟 · 独立人民币账本，仅限纸面交易。按签核后下一次开盘撮合，缺价时不补造记录。</aside>:<aside>合成演练 · 以下账户、订单及 32 期路径仅供功能验证，与实测行情分账。审批后从 T+1 模拟开盘重放。</aside>
 const equity=<div className="grid">{['AI','CIO'].map(k=><article key={k}><small>{k=='AI'?'AI 自主':'人机协作'} · 人民币净值</small><strong>¥ {money(b[k].nav)}</strong><small>{b[k].notice} {b[k].asOf?.slice(0,19)}</small><p>现金 {money(b[k].cash)}　回撤 {(100*b[k].drawdown).toFixed(2)}%</p><p>累计损益 {money(b[k].change)} 元　交易成本 {money(b[k].cost)} 元</p>{Object.entries(b[k].positions).map(([t,p]:any)=><p key={t}>{d.names[t]}　{p.qty} 股　{(p.value/b[k].nav*100).toFixed(2)}%</p>)}</article>)}</div>
 const proposals=forward?<><article><h3>审查结果</h3>{!forward.checks.length&&<p>等待新版工作流完成首次采集。</p>}{forward.checks.map((c:any)=><p key={c.t}>{d.names[c.t]}　{c.reason}</p>)}</article>{[...forward.orders].reverse().map((o:any)=><article key={o.id}>
 <h3>{d.names[o.t]} · {o.sleeve}仓 · {o.qty>0?'买入':'卖出'} {Math.abs(o.qty)} 股</h3>
 <p>{o.reason}</p><small>截止 {o.due.replace('T',' ')} · 快照 {o.source.slice(0,10)}</small>
 <p>AI　{o.AI.status} {o.AI.message}　CIO　{o.CIO.status} {o.CIO.message}</p>
 {o.CIO.status=='待审批'&&<form onSubmit={e=>{e.preventDefault();const qty=Number(new FormData(e.currentTarget).get('qty'));action('paper/approve',{id:o.id,qty,action:qty==o.qty?'批准':'修改'})}}>
 <input aria-label="审批股数" type="number" name="qty" defaultValue={o.qty} required/><button disabled={pending}>确认模拟交易</button>
 <button disabled={pending} className="soft" type="button" onClick={()=>action('paper/approve',{id:o.id,qty:0,action:'拒绝'})}>拒绝</button></form>}</article>)}</>:d.proposals.map((o:any)=><article key={o.t}><h3>{d.names[o.t]} · {o.sleeve}仓</h3><p>模拟买入 {o.qty} 股　{d.decisions[o.t]?.status||'待演练'}</p>{!d.decisions[o.t]&&<form onSubmit={e=>{e.preventDefault();const qty=Number(new FormData(e.currentTarget).get('qty'));action('demo/approve',{t:o.t,qty,status:qty==o.qty?'批准':'修改'})}}><input aria-label="演练数量" name="qty" type="number" defaultValue={o.qty} min="1"/><button disabled={pending}>确认演练数量</button>{['拒绝','未回复'].map(s=><button type="button" key={s} className="soft" onClick={()=>action('demo/approve',{t:o.t,qty:0,status:s})}>{s}</button>)}</form>}</article>)
 return <><Sidebar page={page} titles={titles} go={(i:number)=>{if(i===11)setRoute({sector:'',node:0});go(i);message('')}} d={d}/>
 <main><header><div className="hdr"><h1>{titles[page]}</h1><span className={'badge '+(demo?'simulated':'')}><i/>{demo?'合成演练':'模拟投资'}</span></div>
 <div className="actions"><select aria-label="行情来源" value={mode} onChange={e=>{chooseCompany('');change(e.target.value);set(null);say('');message('')}}><option value="live">实测行情</option><option value="demo">合成行情</option></select>
 <button className="mini" onClick={()=>theme(!dark)} title={dark?'切换浅色':'切换深色'} aria-label={dark?'切换浅色':'切换深色'}><Icon name={dark?'sun':'moon'}/></button>
 <button className="mini print" onClick={()=>window.print()} aria-label="打印" title="打印"><Icon name="print"/></button>
 <button className="ask" onClick={()=>toggle(!show)}><Icon name="bot"/>问投资助理</button></div></header>
 <div className="line"><div><Icon name="calendar" size={15}/>{data?.snap.at?.slice(0,19).replace('T',' ')||'等待采集'}　北京时间　<span>快照 {data?.hash.slice(0,10)}</span></div>
 <div>{!demo&&data&&!d.canResume&&<span title="重启服务并刷新行情后可使用新版审议流程">新版服务待重启</span>}
 {!demo&&data&&d.canResume&&d.models.length===3&&(!data.research||['partial','failed'].includes(data.research.state))&&reviewOpen&&data.companies.some((c:any)=>c.voices.length<5)&&<button title="20 分钟内按需补审，按模型实际调用计费" disabled={pending||d.busy} onClick={()=>action('resume',{})}>补齐审议</button>}
 {!demo&&<button disabled={d.busy||pending} title="更新行情，使用已配置模型，可能产生费用" onClick={()=>action('run',{})}><Icon name="refresh" size={15}/>{d.busy?'正在研究…':'刷新行情与投研'}</button>}</div></div>
 {!demo&&location.port==='8765'&&<article>旧版工作台保留在此，模型配置和研究请使用 <a href="http://127.0.0.1:8766/#models">8766 统一工作台</a>。</article>}
 {msg&&<aside onClick={()=>message('')}>{msg}</aside>}
 {!demo&&page===8&&<ModelKeys d={d} post={post} reload={load}/>}
 {!demo&&<Operations {...{page,d,action,go,pending}}/>}
 {!demo&&panel&&page==0&&<PanelLink p={panel} open={()=>go(2)}/>}
 {!demo&&panel&&page==2&&<Quarter p={panel} openFile={openFile} map={map}/>}
 {(page==10||page==11)&&<ChainDesk demo={demo} selection={route} map={map} news={news} lib={page==11} open={openFile}/>}
 {page==9&&<Valuation data={demo?null:values} demo={demo} target={company} open={openFile}/>}
 {page==3&&<Profiles key={mode} map={map} values={demo?null:values} value={(t:string)=>{chooseCompany(t);go(9)}} d={d} target={company} panel={demo?undefined:panel} demo={demo} inspect={(t:string)=>{pick(t);go(4)}}/>}
 {!data&&page===3?null:!data&&page<5?<article>暂无快照。点击刷新行情与投研，或切换合成行情查看功能。</article>:<>
 {page==1&&<><div className="grid">{data.snap.coverage.map((c:any)=><article key={c.m}><small>{market[c.m]} · 科技候选</small><strong>{rows.filter((r:any)=>r.m==c.m).length} 家</strong><small>{c.total?'读取 '+c.read+' / '+c.total+' 条市场记录':'全市场分母未知'}　{c.error?(demo?'演练':'备用名单'):''}</small></article>)}</div></>}
 {page==0&&<Briefing d={d} rows={rows} books={b} go={go} inspect={(t:string)=>{pick(t);go(4)}} find={(term:string,m:string)=>{f(term);scopeTo(m);go(1)}}/>}
 {page==4&&<Hearing d={d} ticker={ticker} pick={pick} rows={rows} go={go}/>}
 {page==1&&<article><input placeholder="搜索名称、代码、产业、池外" value={filter} onChange={e=>f(e.target.value)}/><select value={scope} onChange={e=>scopeTo(e.target.value)}><option value="">全部市场</option>{Object.keys(market).map(m=><option value={m} key={m}>{market[m]}</option>)}</select><button className="soft" onClick={()=>{f('');scopeTo('')}}>清除筛选</button><small>{list.length} 项 · 名称匹配待复核，日期按交易所当地时间显示</small>{table(list.slice(0,500))}{list.length>500&&<p>显示前 500 项，请筛选。</p>}</article>}
 {page==2&&<><article><h3>本轮行情 · 行业平均涨跌幅</h3>{sectorChart}</article><h3>共同风险传导 · 待验证假设</h3>{Object.entries(d.topics).map(([a,ts]:any)=><article key={a}><b>{a}</b><p>{ts.map((t:string)=>d.names[t]).join('　')}</p></article>)}</>}
 {page==4&&d.previous&&d.previous.hash!=data.hash&&<article><h3>最近模型记录 · {d.previous.at}</h3><small>旧快照 {d.previous.hash.slice(0,12)}，不作为本轮签核。</small>{d.previous.companies.map((c:any)=><details key={c.t}><summary>{c.t} · {c.voices.length} 份回复</summary>{c.voices.map((v:any)=><p key={v.role}>{v.role}　{v.text}</p>)}</details>)}</article>} {page>=5&&page<=7&&<>{sim}{equity}</>}
 {page==5&&<article><h3>压力测试 · 所有持仓同步下跌 20%</h3>{['AI','CIO'].map(k=><p key={k}>{k} 估算损益　¥ {money(b[k].stress)}</p>)}<p>单股 15%　行业 35%　最低现金 10%　回撤 12% 预警、20% 强制复核</p></article>}
 {page==6&&<>{proposals}<article><h3>模拟成交流水</h3>{['AI','CIO'].map(k=>b[k].fills.map((x:any)=><p key={k+x.id}>{k}　{x.t}　{x.time}　{x.qty} 股 × {x.price}　汇率 {x.fx}　成本 ¥{x.cost}</p>))}</article></>}
 {page==7&&<article><h3>双账户累计损益 · 人民币</h3>{perf}<p>人机账户减 AI 账户　¥ {money(b.CIO.nav-b.AI.nav)}。差额含仓位和成本变化，不能据此推断管理能力。</p>{forward?<><p>未回复失效 {forward.orders.filter((o:any)=>o.CIO.status=='未回复失效').length} 次 · 主动拒绝 {forward.orders.filter((o:any)=>o.CIO.status=='拒绝').length} 次</p>{forward.orders.map((o:any)=><p key={o.id}>{o.t}　{o.created.slice(0,10)}　AI {o.AI.status}　CIO {o.CIO.action||o.CIO.status}</p>)}</>:d.proposals.map((o:any)=><p key={o.t}>{o.t}　{d.decisions[o.t]?.status||'尚未处理'}　净损益差 ¥ {money((b.CIO.positions[o.t]?.pnl||0)-b.AI.positions[o.t].pnl)}</p>)}</article>}
 {page==8&&<><article><h3>本月预算占用 ¥ {d.spend} / 500 {d.spend>=400?'· 预算预警':''}</h3><p>已配置模型　{d.models.join('、')||'无 · 本地检索模式'}</p><p>预算占用包含失败请求的预留，实际费用以平台账单为准。单次检测会调用所选模型。</p>
 {d.health?<><div>{d.models.map((provider:string)=><button disabled={pending} className="soft" key={provider} onClick={async()=>{wait(true);try{let v=await post('check/'+provider,{});message(provider+' · '+v.status);await load()}catch(e){message(String(e))}finally{wait(false)}}}>检测 {provider}</button>)}</div>
 <div className="scroll"><table><thead><tr>{['服务','状态','调用','Token','预算占用（元）'].map(x=><th key={x}>{x}</th>)}</tr></thead><tbody>{d.health.map((h:any)=><tr key={h.provider+h.status}><td>{h.provider}</td><td>{h.status=='unverified'?'未确认 · 预留':h.status}</td><td>{h.calls}</td><td>{h.tokens}</td><td>{h.amount}</td></tr>)}</tbody></table></div>
 <small>401 请检查密钥　403 访问权限　404 接口或模型　429 额度或频率　400 参数兼容性</small></>:<aside>当前终端仍运行旧版服务。重启后可查看诊断记录。</aside>}
 <details><summary>研究流程与 Skills</summary>{d.skills.join(' / ')}</details></article><article><h3>调度与审计</h3>{d.events.map((e:any)=><p key={e.id}>{e.stamp}　{e.action}　{e.detail}</p>)}</article></>}
 </>}</main>
 {show&&<section><button style={{float:'right'}} onClick={()=>toggle(false)}>关闭</button><h3>投资助理</h3><p>只读查询 · {demo?'合成测试':'当前快照'}</p><button className="soft" onClick={()=>say(reviewStatus(d))}>本轮为何没有决议？</button><button className="soft" onClick={()=>say(['AI','CIO'].map(k=>k+' 账户 · 持仓 '+Object.keys(b[k].positions).length+' 家，若全部持仓下跌 20%，模拟损益 ¥ '+money(b[k].stress)).join('\n'))}>压力测试</button><textarea placeholder="查询公司代码或产业方向"  value={q} onChange={e=>query(e.target.value)}/><button disabled={!q||pending} onClick={async()=>{wait(true);try{say((!demo&&localValueAnswer(values,q))||(await post('ask',{mode,q})).text)}catch(e){say(String(e))}finally{wait(false)}}}>查询</button><p>{answer}</p></section>}</>}
createRoot(document.getElementById('root')!).render(<App/>)
