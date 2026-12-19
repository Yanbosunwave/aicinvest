import React,{useState} from 'react'
const configs=[
 ['OPENAI','OpenAI','gpt-6.3-astra','402.52'],
 ['DEEPSEEK','DeepSeek','deepseek-flash','8'],
 ['MOONSHOT','Kimi / Moonshot','','68']
]
export function ModelKeys({d,post,reload}:any){
 const [busy,working]=useState(false),[note,say]=useState(''),[ids,update]=useState<any>({})
 const s=d.modelSettings
 if(!s?.enabled)return null
 async function query(k:string,form:HTMLFormElement){
  const key=(form.elements.namedItem(k) as HTMLInputElement).value.trim()
  if(!key){say('请先填写该平台密钥');return}
  working(true);say('读取模型目录…')
  try{
   const data=await post('models/catalog/'+k,{key})
   update({...ids,[k]:data.ids});say(data.notice)
  }catch(e){say(String(e))}finally{working(false)}
 }
 async function submit(form:HTMLFormElement){
  const values=new FormData(form)
  const providers=Object.fromEntries(configs.map(([k])=>[k,{
    key:String(values.get(k)).trim(),model:String(values.get(k+'model')).trim(),rate:Number(values.get(k+'rate'))
  }]))
  working(true);say('正在核对三家官方模型目录…')
  try{
   await post('models',{providers,persist:values.has('save')})
   form.reset();update({});say('三个模型目录均已核验。尚未调用付费对话。');await reload()
  }catch(e){say(String(e))}finally{working(false)}
 }
 async function forget(){
  if(!window.confirm('清除 8766 本次配置和此前加密保存的密钥？原有研究及账本将保留。'))return
  working(true)
  try{await post('models',{forget:true});say('配置已清除');await reload()}
  catch(e){say(String(e))}finally{working(false)}
 }
 return <article id="models" className="keysetup">
 <h3>模型配置　{d.models.length}/3</h3>
 <p>OpenAI · {s.proxy?'已指定代理':'缺代理，禁止直连'}　 DeepSeek / Kimi · 直连</p>
 <small>{s.auto?'固定窗口自动研究已开':'未开启定时付费研究'}　{ s.error?'加密配置未能读取':s.saved?'已为当前 Windows 用户加密保存':'未保存到磁盘'}</small>
 <details open={!d.models.length}><summary>配置或更换三家模型</summary>
 <p>请在本机填写密钥。可先读取各自的目录，再核对型号和每百万 Token 最高人民币单价。单价沿用此前提供的预算估计。</p>
 <form autoComplete="off" onSubmit={e=>{e.preventDefault();submit(e.currentTarget)}}>
 {configs.map(([k,label,model,price])=><fieldset disabled={busy} key={k}><legend>{label}</legend>
 <label>API Key<input required minLength={8} maxLength={2048} name={k} type="password" autoComplete="new-password" placeholder="仅在此输入" /></label>
 <button className="soft" type="button" onClick={e=>query(k,e.currentTarget.form!)}>读取目录</button>
 <label>模型 ID{ids[k]?.length?<select name={k+'model'} defaultValue={ids[k].includes(model)?model:''} required>
 <option value="">请选择型号</option>{ids[k].map((x:string)=><option key={x}>{x}</option>)}</select>:
 <input required name={k+'model'} defaultValue={model} placeholder="读取目录后选择" autoComplete="off"/>}</label>
 <label>元 / 百万 Token<input type="number" name={k+'rate'} step="any" min="0.000001" required defaultValue={price}/></label>
 </fieldset>)}
 <p><label><input name="save" type="checkbox" defaultChecked={s.saved} disabled={busy}/> 用当前 Windows 账户加密保存，登录后自动加载</label></p>
 <button disabled={busy||d.busy||!s.proxy}>核验目录并启用</button>
 <small>　只查询目录，不测试付费对话。启用后手动刷新投研会计费。</small>
 </form></details>
 {(d.models.length>0||s.saved)&&<button className="soft" disabled={busy||d.busy} onClick={forget}>清除 8766 配置</button>}
 <p role="status">{note}</p></article>
}
