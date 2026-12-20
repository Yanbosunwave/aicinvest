import React from 'react'
import {useI18n} from './i18n'

const marks={
 desk:'M3 3h7v9H3zM14 3h7v5h-7zM3 16h7v5H3zM14 12h7v9h-7z',
 radar:'M19 6a9 9 0 1 0 2 8 M15 8a5 5 0 1 0 2 6 M12 12l9-9 M13 12a1 1 0 1 1-2 0 1 1 0 1 1 2 0',
 network:'M9 3h6v5H9zM3 16h6v5H3zM15 16h6v5h-6zM12 8v4M6 16v-4h12v4',
 building:'M2 21h20M5 21V5l10-2v18M15 9h5v12M9 9h2M9 13h2M9 17h2',
 team:'M4 20v-1a5 5 0 0 1 5-5h2a5 5 0 0 1 5 5v1M14 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M17 4a4 4 0 0 1 0 7m1 4q3 1 3 5',
 shield:'M12 2l8 3v6q0 7-8 11-8-4-8-11V5zM8 12l3 3 5-6',
 trade:'M3 7h17l-4-4M21 17H4l4 4M5 7v4m14 2v4',
 chart:'M3 3v18h18M7 16v-4m6 4V8m6 8V4',
 chip:'M5 5h14v14H5zM9 9h6v6H9zM9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3',
 sun:'M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5M19 19l-1.5-1.5M5 19l1.5-1.5M19 5l-1.5 1.5',
 moon:'M21 13A9 9 0 0 1 11 3a9 9 0 1 0 10 10',
 print:'M7 8V3h10v5M6 17H3V8h18v9h-3M7 14h10v7H7zM17 11h1',
 bot:'M11 3Q10 11 3 12q7 1 8 9 1-8 8-9-7-1-8-9M19 2v6m-3-3h6',
 refresh:'M20 6v5h-5M4 18v-5h5M20 11A8 8 0 0 0 5 7m-1 6a8 8 0 0 0 15 4',
 pulse:'M2 12h5l3-8 4 16 3-8h5',
 right:'M9 5l7 7-7 7',
 calendar:'M3 5h18v16H3zM7 3v5m10-5v5M3 11h18',
 bars:'M4 17h2v3H4zm7-6h2v9h-2zm7-7h2v16h-2z'
}
export function Icon({name,size=18}:{name:string,size?:number}){
 return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" strokeLinecap="round"><path d={marks[name]}/></svg>
}
const order=[0,1,2,3,10,11,4,5,6,7,9,8]
const navMarks=['desk','radar','network','building','team','shield','trade','chart','chip','bars','network','calendar']
const groups={0:'市场研究',4:'决策与执行',8:'系统',9:'估值研究'}
export function Sidebar({titles,go,page,d}:any){
 const {lang,t}=useI18n()
 React.useEffect(()=>{
  const wrap=document.querySelector<HTMLElement>('nav .navitems')
  const el=wrap?.querySelector<HTMLElement>('[aria-current=page]')
  if(!wrap||!el)return
  const p=wrap.getBoundingClientRect(),b=el.getBoundingClientRect()
  if(b.top<p.top)wrap.scrollTop+=b.top-p.top-10
  if(b.bottom>p.bottom)wrap.scrollTop+=b.bottom-p.bottom+10
  if(b.left<p.left)wrap.scrollLeft+=b.left-p.left-6
  if(b.right>p.right)wrap.scrollLeft+=b.right-p.right+6
 },[page])
 return <nav aria-label={t('工作台导航')}><div className="identity">
 <svg viewBox="0 0 42 42" width="39" height="39" fill="none" aria-hidden="true">
 <path d="M2 36L19 4h6l-17 32Z" fill="#5eedee"/><path d="M12 36L27 8l13 28h-7L26.5 21 19 36Z" fill="#599cff"/>
 <path d="M17 29h17l-3-6H20Z" fill="#e0fcff"/></svg>
 <div><b>{t('智研资本')}</b><small>{lang==='zh'?'AIC INVEST':'RESEARCH TERMINAL'}</small></div></div>
 <div className="navitems">{order.map(i=><React.Fragment key={i}>
 {groups[i]&&<small className="group">{t(groups[i])}</small>}
 <button aria-current={page==i?'page':undefined} className={page===i?'on':''} onClick={()=>go(i)}><Icon name={navMarks[i]}/>{t(titles[i])}{i===8&&<i className="beacon"/>}</button>
 </React.Fragment>)}</div>
 <footer><div className="sys"><Icon name="chip"/>{t('模型配置')}　{d.models.length}/3</div>
 <div className="profile"><div>{lang==='zh'?'黄':'YH'}</div><div><b>{lang==='zh'?'黄彦博':'Yanbo Huang'}</b><small>{t('基金经理')}　·　CIO</small></div></div></footer></nav>
}
export const Field=React.memo(function Field(){
 // Decorative contour surface, independent of the actual price series.
 const lines=Array.from({length:28},(_,j)=>Array.from({length:83},(_,i)=>{
 const x=i*6,y=134+j*2.8-(88-j*1.7)*Math.exp(-(((x-180-j*6)/80)**2))-44*Math.sin(x/54+j*.06)*Math.exp(-(((x-252)/172)**2))
 return [x,y].map(v=>v.toFixed(1)).join(',')
 }))
 return <svg className="contours" aria-hidden="true" viewBox="0 0 492 216" preserveAspectRatio="none" fill="none">
 <defs><linearGradient id="sea"><stop stopColor="#3284f9" stopOpacity="0"/><stop offset=".35" stopColor="#438eff"/><stop offset=".59" stopColor="#49f4f1"/><stop offset="1" stopColor="#438eff" stopOpacity="0"/></linearGradient></defs>
 <g stroke="url(#sea)" strokeWidth=".78">{lines.map((l,i)=><polyline key={i} points={l.join(' ')} opacity={.82-i*.021}/>)}
 {lines[0].map((_,i)=>i%3==0&&<polyline key={'v'+i} points={lines.map(l=>l[i]).join(' ')} opacity=".22"/>)}</g></svg>
})
