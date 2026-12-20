import React,{useEffect,useState} from 'react'
import {createPortal} from 'react-dom'
import './quote.css'
import {useI18n} from './i18n'

export type Bar=[string,number]
type Mark={index:number,x:number,y:number}
const unit:Record<string,string>={US:'美元',A:'人民币',HK:'港元'}
const number=(price:number)=>price.toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:4})
export function quoteDate(r:any){
 if(r.session)return r.session
 if(!r.epoch)return ''
 return new Intl.DateTimeFormat('sv-SE',{timeZone:r.m==='US'?'America/New_York':'Asia/Shanghai'}).format(new Date(r.epoch*1000))
}

function usePointer(length:number){
 const [point,set]=useState<Mark|null>(null)
 const hide=()=>set(null)
 const visible=!!point
 useEffect(()=>{
  if(!visible)return
  const clear=(e:KeyboardEvent)=>{if(e.key==='Escape')hide()}
  window.addEventListener('scroll',hide,true)
  window.addEventListener('resize',hide)
  window.addEventListener('keydown',clear)
  document.addEventListener('pointerdown',hide,true)
  return ()=>{
   window.removeEventListener('scroll',hide,true)
   window.removeEventListener('resize',hide)
   window.removeEventListener('keydown',clear)
   document.removeEventListener('pointerdown',hide,true)
  }
 },[visible])
 function anchor(el:Element,index?:number,x?:number){
  const rect=el.getBoundingClientRect()
  const i=index??Math.round(((x??rect.left)-rect.left)/Math.max(rect.width,1)*(length-1))
  const j=Math.min(length-1,Math.max(0,i))
  set({index:j,x:rect.left+rect.width*(length>1?j/(length-1):.5),y:rect.top>116?rect.top-108:Math.min(rect.bottom+6,window.innerHeight-104)})
 }
 function hover(e:React.PointerEvent<Element>){anchor(e.currentTarget,undefined,e.clientX)}
 function step(e:React.KeyboardEvent<Element>){
  const i=point?.index??length-1
  const keys:Record<string,number>={ArrowLeft:i-1,ArrowRight:i+1,Home:0,End:length-1}
  if(e.key in keys){e.preventDefault();anchor(e.currentTarget,keys[e.key])}
 }
 return {point,events:{onPointerEnter:hover,onPointerMove:hover,onPointerDown:hover,
  onPointerLeave:(e:React.PointerEvent)=>{if(e.pointerType!=='touch')hide()},onPointerCancel:hide,
  onBlur:hide,onFocus:(e:React.FocusEvent<Element>)=>{if(e.target.matches(':focus-visible'))anchor(e.currentTarget,length-1)},onKeyDown:step}}
}

function Bubble({point,day,price,label,currency,note}:{point:Mark,day:string,price:number,label:string,currency:string,note?:string}){
 const {lang,t}=useI18n()
 return createPortal(<div className="quoteBubble" role="tooltip" style={{left:Math.max(8,Math.min(window.innerWidth-238,point.x-115)),top:Math.max(4,point.y)}}>
 <div><time>{day||(lang==='zh'?'日期待核':'Date unverified')}</time><span>{label}</span></div><b>{number(price)} <small>{t(unit[currency])||currency}</small></b>
 {note&&<div>{note}</div>}</div>,document.body)
}

export function Price({day,price,code,currency,note,children}:{day:string,price:number,code:string,currency:string,note?:string,children:React.ReactNode}){
 const {point,events}=usePointer(1)
 if(!Number.isFinite(price))return <>{children}</>
 return <span className="quoteHover" tabIndex={0} {...events}>{children}
 {point&&<Bubble point={point} day={day} price={price} label={code} currency={currency} note={note}/>}</span>
}

export function PriceTrace({a,b,label,code,market,mini=false}:{a:Bar[],b?:Bar[],label?:string,code:string,market:string,mini?:boolean}){
 const {lang}=useI18n(),zh=lang==='zh'
 const {point,events}=usePointer(a.length)
 if(!a.length)return null
 const series=b?[a,b].map(xs=>xs.map(v=>100*(v[1]/xs[0][1]-1))):[a.map(v=>v[1])]
 const bottom=Math.min(...series.flat()),span=Math.max(...series.flat())-bottom||1
 const y=(v:number)=>mini?26-(v-bottom)*24/span:91-(v-bottom)*84/span
 const width=mini?100:580
 const x=(i:number)=>width*i/Math.max(1,a.length-1)
 const idx=point?Math.min(a.length-1,point.index):0
 return <><svg className="quoteTrace" role={mini?'img':'slider'} aria-label={mini?(zh?'历史价格走势':'Historical price trend'):(zh?'个股和'+label+'累计涨跌走势，左右键逐日查看':'Cumulative stock and '+label+' returns; use left and right arrows to inspect each day')}
 tabIndex={mini?undefined:0} aria-valuemin={mini?undefined:1} aria-valuemax={mini?undefined:a.length} aria-valuenow={mini?undefined:point?idx+1:a.length}
 aria-valuetext={mini?undefined:a[point?idx:a.length-1].join(' ')} {...events}
 width={mini?94:undefined} height={mini?28:undefined} viewBox={mini?'0 0 100 28':'0 0 580 102'} preserveAspectRatio="none">
 {!mini&&<path d={'M0 '+y(0)+' H580'} stroke="var(--edge)" strokeDasharray="4 3"/>}
 {series.map((s,i)=><polyline key={i} fill="none" stroke={mini?(s.at(-1)!>=s[0]?'var(--rise)':'var(--fall)'):i?'var(--muted)':'var(--accent)'} strokeWidth={mini?1.8:i?1.4:2.2} vectorEffect="non-scaling-stroke" points={s.map((v,j)=>x(j)+','+y(v)).join(' ')}/>)}
 {point&&<g pointerEvents="none"><line x1={x(idx)} x2={x(idx)} y1={0} y2="100%" stroke="var(--muted)" strokeDasharray="3 3" vectorEffect="non-scaling-stroke"/>
 {series.map((s,i)=><circle key={i} cx={x(idx)} cy={y(s[idx])} r={mini?2.6:4} stroke="var(--surface)" fill={i?'var(--muted)':'var(--accent)'} strokeWidth={1.5}/>)}</g>}
 </svg>
 {point&&<Bubble point={point} day={a[idx][0]} price={a[idx][1]} label={code} currency={market}
 note={b?(zh?'区间 ':'Period ')+series[0][idx].toFixed(2)+'% · '+label+' '+series[1][idx].toFixed(2)+'%':(zh?'历史行情':'Historical prices')}/>}</>
}
