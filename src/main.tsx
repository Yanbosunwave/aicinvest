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
import {RiskPanel} from './Risk'
import {TradingGuide,OrderCard,FillLedger} from './Trading'
import {I18nProvider,useI18n} from './i18n'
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
 const {lang,setLang,t}=useI18n()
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
 async function load(){let r=await fetch('/api/desk?mode='+mode);if(r.ok){const fresh=await r.json();if(activeMode.current===mode)set(fresh)}else message(t('读取失败，请刷新重试'))}
 useEffect(()=>{load();let id=setInterval(load,8000);return()=>clearInterval(id)},[mode])
 async function post(url:string,obj:any){
 const r=await fetch('/api/'+url,{method:'POST',headers:{'Content-Type':'application/json','X-Desk':d.nonce},body:JSON.stringify(obj)})
 const v=await r.json(); if(!r.ok)throw Error(typeof v.detail=='string'?v.detail:(lang==='zh'?'检查输入格式':'Check the input'));return v}
 async function action(url:string,obj:any){wait(true);try{await post(url,obj);message(t(url=='run'||url=='resume'?'研究任务已提交，工作台会自动更新。':'决定已记录'));await load()}catch(e){message(t(String(e)))}finally{wait(false)}}
 if(!d)return <main>{t('正在读取本地数据库…')} {msg}</main>
 const demo=mode=='demo',data=d.data,rows=data?current(data.snap):[],forward=!demo&&d.paper,b=forward?d.paper.books:d.books
 const age=Date.now()-Date.parse(data?.snap.at)
 const reviewOpen=age>=0&&age<=1200000
 const list=rows.filter((r:any)=>(!scope||scope==r.m)&&[r.t,r.n,r.s,r.pool].join(' ').toLowerCase().includes(filter.toLowerCase()))
 const table=(rs:any[])=><div className="scroll"><table><thead><tr>{['证券','市场','产业','价格 · 原币','涨跌幅','相对中位数','层级','行情日期'].map(x=><th key={x}>{t(x)}</th>)}</tr></thead><tbody>{rs.map(r=><tr key={r.m+r.t}><td><button className="textlink" onClick={()=>openFile(r.t)}>{t(r.n)}</button><small>{r.t}</small></td><td>{t(market[r.m])}</td><td>{t(r.s)}</td><td><Price code={r.t} currency={r.m} day={demo?t('合成演练'):quoteDate(r)} price={r.p}>{r.p}</Price></td><td className={color(r.ch)}>{r.ch}%</td><td>{r.relative} pp</td><td>{t(r.pool)}</td><td>{r.epoch?new Date(r.epoch*1000).toLocaleDateString(lang==='zh'?'zh-CN':'en-US',{timeZone:r.m=='US'?'America/New_York':'Asia/Shanghai'}):t(r.src)}</td></tr>)}</tbody></table>{!rs.length&&<p>{t('无匹配记录')}</p>}</div>
 const bars=d.sectors.map((s:string)=>{const group=rows.filter((r:any)=>r.s==s);return group.length?+(group.reduce((a:number,x:any)=>a+x.ch,0)/group.length).toFixed(2):null})
 const sectorChart=<Chart options={{grid:{left:98,right:38,top:5,bottom:26},tooltip:{trigger:'axis'},yAxis:{type:'category',data:d.sectors.map(t),inverse:true,axisTick:{show:false}},xAxis:{type:'value',axisLabel:{formatter:'{value}%'}},series:[{type:'bar',barWidth:14,data:bars.map((v:any)=>({value:v,itemStyle:{color:v>0?(dark?'#ff807a':'#b34e38'):(dark?'#42dfbc':'#107968')}}))}]}}/>
 const perf=<Chart options={{tooltip:{trigger:'axis'},legend:{data:['AI','CIO']},grid:{left:62,right:24,top:40,bottom:30},xAxis:{type:'category',data:b.AI.curve.map((_:any,i:number)=>'T+'+(i+1))},yAxis:{type:'value',scale:true},series:['AI','CIO'].map((n,i)=>({name:n,type:'line',showSymbol:false,data:b[n].curve.map((v:number)=>+(v-10000000).toFixed(2)),color:i?(dark?'#ffba62':'#ba7025'):(dark?'#59c3ff':'#167165')}))}}/>
 const sim=<aside>{t(forward?'实测模拟 · 独立人民币账本，仅限纸面交易。按签核后下一次开盘撮合，缺价时不补造记录。':'合成演练 · 以下账户、订单及 32 期路径仅供功能验证，与实测行情分账。审批后从 T+1 模拟开盘重放。')}</aside>
 const equity=<div className="grid">{['AI','CIO'].map(k=><article key={k}><small>{t(k=='AI'?'AI 自主':'人机协作')} · {t('人民币净值')}</small><strong>¥ {money(b[k].nav)}</strong><small>{t(b[k].notice)} {b[k].asOf?.slice(0,19)}</small><p>{t('现金')} {money(b[k].cash)}　{t('回撤')} {(100*b[k].drawdown).toFixed(2)}%</p><p>{t('累计损益')} {money(b[k].change)} {t('元')}　{t('交易成本')} {money(b[k].cost)} {t('元')}</p>{Object.entries(b[k].positions).map(([code,p]:any)=><p key={code}>{t(d.names[code])}　{p.qty} {t('股')}　{(p.value/b[k].nav*100).toFixed(2)}%</p>)}</article>)}</div>
 const proposals=forward?<><article><h3>{t('本轮处理结果 · 包含不交易与阻断原因')}</h3>{!forward.checks.length&&<p>{t('当前没有新处理结果。上方审议轨迹保留历史意见，不代表已生成买卖提案。')}</p>}{forward.checks.map((c:any)=><p key={c.t}><b>{t(d.names[c.t])}　{c.t}</b><br/>{t(c.reason)}</p>)}</article>{[...forward.orders].reverse().map((o:any)=><OrderCard key={o.id} o={o} names={d.names} pending={pending} action={action}/>)}</>:d.proposals.map((o:any)=><article key={o.t}><h3>{t(d.names[o.t])} · {t(o.sleeve)}</h3><p>{t('模拟买入')} {o.qty} {t('股')}　{t(d.decisions[o.t]?.status||'待演练')}</p>{!d.decisions[o.t]&&<form onSubmit={e=>{e.preventDefault();const qty=Number(new FormData(e.currentTarget).get('qty'));action('demo/approve',{t:o.t,qty,status:qty==o.qty?'批准':'修改'})}}><input aria-label={lang==='zh'?'演练数量':'Rehearsal quantity'} name="qty" type="number" defaultValue={o.qty} min="1"/><button disabled={pending}>{t('确认演练数量')}</button>{['拒绝','未回复'].map(s=><button type="button" key={s} className="soft" onClick={()=>action('demo/approve',{t:o.t,qty:0,status:s})}>{t(s)}</button>)}</form>}</article>)
 return <><Sidebar page={page} titles={titles} go={(i:number)=>{if(i===11)setRoute({sector:'',node:0});go(i);message('')}} d={d}/>
 <main><header><div className="hdr"><h1>{t(titles[page])}</h1><span className={'badge '+(demo?'simulated':'')}><i/>{t(demo?'合成演练':'AI 生成研究 · 模拟投资')}</span></div>
 <div className="actions"><select aria-label={t('行情来源')} value={mode} onChange={e=>{chooseCompany('');change(e.target.value);set(null);say('');message('')}}><option value="live">{t('实测行情')}</option><option value="demo">{t('合成行情')}</option></select>
 <button className="mini language" onClick={()=>setLang(lang==='zh'?'en':'zh')} title={lang==='zh'?'Switch to English':'切换为中文'} aria-label={lang==='zh'?'Switch to English':'切换为中文'}>{lang==='zh'?'EN':'中'}</button>
 <button className="mini" onClick={()=>theme(!dark)} title={t(dark?'切换浅色':'切换深色')} aria-label={t(dark?'切换浅色':'切换深色')}><Icon name={dark?'sun':'moon'}/></button>
 <button className="mini print" onClick={()=>window.print()} aria-label={t('打印')} title={t('打印')}><Icon name="print"/></button>
 <button className="ask" onClick={()=>toggle(!show)}><Icon name="bot"/>{t('问投资助理')}</button></div></header>
 <div className="line"><div><Icon name="calendar" size={15}/>{data?.snap.at?.slice(0,19).replace('T',' ')||t('等待采集')}　{t('北京时间')}　<span>{t('快照')} {data?.hash.slice(0,10)}</span></div>
 <div>{!demo&&data&&!d.canResume&&<span title={t('重启服务并刷新行情后可使用新版审议流程')}>{t('新版服务待重启')}</span>}
 {!demo&&data&&d.canResume&&d.models.length===3&&(!data.research||['partial','failed'].includes(data.research.state))&&reviewOpen&&data.companies.some((c:any)=>c.voices.length<5)&&<button title={t('20 分钟内按需补审，按模型实际调用计费')} disabled={pending||d.busy} onClick={()=>action('resume',{})}>{t('补齐审议')}</button>}
 {!demo&&<button disabled={d.busy||pending} title={t('更新行情，使用已配置模型，可能产生费用')} onClick={()=>action('run',{})}><Icon name="refresh" size={15}/>{t(d.busy?'正在研究…':'刷新行情与投研')}</button>}</div></div>
 <div className="legal-disclaimer" role="note"><b>{t('免责声明')}</b><span>{t('AIC Invest 仅用于投资研究和纸面模拟，AI 生成内容可能存在错误，不构成证券投资咨询、收益承诺或真实交易指令。行情与财务数据可能延迟、缺失或待核；真实投资请独立判断，并通过持牌机构办理。')}</span></div>
 {!demo&&location.port==='8765'&&<article>{t('旧版工作台保留在此，模型配置和研究请使用')} <a href="http://127.0.0.1:8766/#models">{t('8766 统一工作台')}</a>。</article>}
 {msg&&<aside onClick={()=>message('')}>{msg}</aside>}
 {!demo&&page===8&&<ModelKeys d={d} post={post} reload={load}/>}
 {!demo&&<Operations {...{page,d,action,go,pending}}/>}
 {!demo&&panel&&page==0&&<PanelLink p={panel} open={()=>go(2)}/>}
 {!demo&&panel&&page==2&&<Quarter p={panel} openFile={openFile} map={map}/>}
 {(page==10||page==11)&&<ChainDesk demo={demo} selection={route} map={map} news={news} lib={page==11} open={openFile}/>}
 {page==9&&<Valuation data={demo?null:values} demo={demo} target={company} open={openFile}/>}
 {page==3&&<Profiles key={mode} map={map} values={demo?null:values} value={(t:string)=>{chooseCompany(t);go(9)}} d={d} target={company} panel={demo?undefined:panel} demo={demo} inspect={(t:string)=>{pick(t);go(4)}}/>}
 {!data&&page===3?null:!data&&page<5?<article>{t('暂无快照。点击刷新行情与投研，或切换合成行情查看功能。')}</article>:<>
 {page==1&&<><div className="grid">{data.snap.coverage.map((c:any)=><article key={c.m}><small>{t(market[c.m])} · {lang==='zh'?'科技候选':'Technology Candidates'}</small><strong>{rows.filter((r:any)=>r.m==c.m).length} {t('家')}</strong><small>{c.total?t('读取')+' '+c.read+' / '+c.total+' '+t('条市场记录'):t('全市场分母未知')}　{c.error?t(demo?'合成演练':'备用名单'):''}</small></article>)}</div></>}
 {page==0&&<Briefing d={d} rows={rows} books={b} go={go} inspect={(t:string)=>{pick(t);go(4)}} find={(term:string,m:string)=>{f(term);scopeTo(m);go(1)}}/>}
 {page==4&&<Hearing d={d} ticker={ticker} pick={pick} rows={rows} go={go}/>}
 {page==1&&<article><input placeholder={t('搜索名称、代码、产业、池外')} value={filter} onChange={e=>f(e.target.value)}/><select aria-label={t('全部市场')} value={scope} onChange={e=>scopeTo(e.target.value)}><option value="">{t('全部市场')}</option>{Object.keys(market).map(m=><option value={m} key={m}>{t(market[m])}</option>)}</select><button className="soft" onClick={()=>{f('');scopeTo('')}}>{t('清除筛选')}</button><small>{list.length} {t('项 · 名称匹配待复核，日期按交易所当地时间显示')}</small>{table(list.slice(0,500))}{list.length>500&&<p>{t('显示前 500 项，请筛选。')}</p>}</article>}
 {page==2&&<><article><h3>{t('本轮行情 · 行业平均涨跌幅')}</h3>{sectorChart}</article><h3>{t('共同风险传导 · 待验证假设')}</h3>{Object.entries(d.topics).map(([a,ts]:any)=><article key={a}><b>{t(a)}</b><p>{ts.map((code:string)=>t(d.names[code])).join(' · ')}</p></article>)}</>}
 {page==4&&d.previous&&d.previous.hash!=data.hash&&<article><h3>{t('最近模型记录')} · {d.previous.at}</h3><small>{t('旧快照')} {d.previous.hash.slice(0,12)}{t('，不作为本轮签核。')}</small>{d.previous.companies.map((c:any)=><details key={c.t} data-original-text={lang==='zh'?undefined:'model'}><summary>{c.t} · {c.voices.length} {t('份回复')}</summary>{c.voices.map((v:any)=><p key={v.role}>{t(v.role)}　{v.text}</p>)}</details>)}</article>} {page==5&&demo&&<RiskPanel books={b} names={d.names} synthetic/>}
 {page==6&&<TradingGuide/>}
 {page>=5&&page<=7&&sim}{(page===6||page===7)&&equity}
 {page==6&&<>{proposals}<FillLedger books={b} names={d.names}/></>}
 {page==7&&<article><h3>{t('双账户累计损益 · 人民币')}</h3>{perf}<p>{t('人机账户减 AI 账户')}　¥ {money(b.CIO.nav-b.AI.nav)}。{t('差额含仓位和成本变化，不能据此推断管理能力。')}</p>{forward?<><p>{t('未回复失效')} {forward.orders.filter((o:any)=>o.CIO.status=='未回复失效').length} {t('次')} · {t('主动拒绝')} {forward.orders.filter((o:any)=>o.CIO.status=='拒绝').length} {t('次')}</p>{forward.orders.map((o:any)=><p key={o.id}>{o.t}　{o.created.slice(0,10)}　AI {t(o.AI.status)}　CIO {t(o.CIO.action||o.CIO.status)}</p>)}</>:d.proposals.map((o:any)=><p key={o.t}>{o.t}　{t(d.decisions[o.t]?.status||'尚未处理')}　{lang==='zh'?'净损益差':'P&L difference'} ¥ {money((b.CIO.positions[o.t]?.pnl||0)-b.AI.positions[o.t].pnl)}</p>)}</article>}
 {page==8&&<><article><h3>{t('本月预算占用')} ¥ {d.spend} / 500 {d.spend>=400?'· '+t('预算预警'):''}</h3><p>{t('已配置模型')}　{d.models.join(' / ')||t('无 · 本地检索模式')}</p><p>{t('预算占用包含失败请求的预留，实际费用以平台账单为准。')}{t('单次检测会调用所选模型。')}</p>
 {d.health?<><div>{d.models.map((provider:string)=><button disabled={pending} className="soft" key={provider} onClick={async()=>{wait(true);try{let v=await post('check/'+provider,{});message(provider+' · '+v.status);await load()}catch(e){message(t(String(e)))}finally{wait(false)}}}>{t('检测')} {provider}</button>)}</div>
 <div className="scroll"><table><thead><tr>{['服务','状态','调用','Token','预算占用（元）'].map(x=><th key={x}>{t(x)}</th>)}</tr></thead><tbody>{d.health.map((h:any)=><tr key={h.provider+h.status}><td>{h.provider}</td><td>{h.status=='unverified'?(lang==='zh'?'未确认 · 预留':'Unverified · Reserved'):t(h.status)}</td><td>{h.calls}</td><td>{h.tokens}</td><td>{h.amount}</td></tr>)}</tbody></table></div>
 <small>{t('401 请检查密钥　403 访问权限　404 接口或模型　429 额度或频率　400 参数兼容性')}</small></>:<aside>{t('当前终端仍运行旧版服务。重启后可查看诊断记录。')}</aside>}
 <details><summary>{t('研究流程与 Skills')}</summary>{d.skills.join(' / ')}</details></article><article><h3>{t('调度与审计')}</h3>{d.events.map((e:any)=><p key={e.id}>{e.stamp}　{t(e.action)}　{t(e.detail)}</p>)}</article></>}
 </>}</main>
 {show&&<section><button style={{float:'right'}} onClick={()=>toggle(false)}>{t('关闭')}</button><h3>{t('投资助理')}</h3><p>{t('只读查询')} · {t(demo?'合成测试':'当前快照')}</p><button className="soft" onClick={()=>say(reviewStatus(d,lang))}>{t('本轮为何没有决议？')}</button><button className="soft" onClick={()=>say(['AI','CIO'].map(k=>k+' '+t('账户')+' · '+(lang==='zh'?'持仓 ':'Positions ')+Object.keys(b[k].positions).length+' '+t('家')+(lang==='zh'?'，若全部持仓下跌 20%，模拟损益 ¥ ':' · 20% stock decline · Paper P&L ¥ ')+money(b[k].stress)).join('\n'))}>{t('压力测试')}</button><textarea placeholder={t('查询公司代码或产业方向')} value={q} onChange={e=>query(e.target.value)}/><button disabled={!q||pending} onClick={async()=>{wait(true);try{say((!demo&&localValueAnswer(values,q,lang))||(await post('ask',{mode,q})).text)}catch(e){say(String(e))}finally{wait(false)}}}>{t('查询')}</button>{lang==='en'&&/[\u3400-\u9fff]/.test(answer)?<details data-original-text="model"><summary>Original Chinese Response</summary><p>{answer}</p></details>:<p>{answer}</p>}</section>}</>}
createRoot(document.getElementById('root')!).render(<I18nProvider><App/></I18nProvider>)
