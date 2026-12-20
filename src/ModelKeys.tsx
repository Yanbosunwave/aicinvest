import React,{useState} from 'react'
import {useI18n} from './i18n'
const configs=[
 ['OPENAI','OpenAI','gpt-6.3-astra','402.52'],
 ['DEEPSEEK','DeepSeek','deepseek-flash','8'],
 ['MOONSHOT','Kimi / Moonshot','','68']
]
export function ModelKeys({d,post,reload}:any){
 const {lang}=useI18n()
 const [busy,working]=useState(false),[note,say]=useState(''),[ids,update]=useState<any>({})
 const s=d.modelSettings
 if(!s?.enabled)return null
 async function query(k:string,form:HTMLFormElement){
  const key=(form.elements.namedItem(k) as HTMLInputElement).value.trim()
  if(!key){say(lang==='zh'?'请先填写该平台密钥':'Enter the provider API key first');return}
  working(true);say(lang==='zh'?'读取模型目录…':'Loading model catalog…')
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
  working(true);say(lang==='zh'?'正在核对三家官方模型目录…':'Checking all three official model catalogs…')
  try{
   await post('models',{providers,persist:values.has('save')})
   form.reset();update({});say(lang==='zh'?'三个模型目录均已核验。尚未调用付费对话。':'All three model catalogs verified. No paid conversation has been called.');await reload()
  }catch(e){say(String(e))}finally{working(false)}
 }
 async function forget(){
  if(!window.confirm(lang==='zh'?'清除 8766 本次配置和此前加密保存的密钥？原有研究及账本将保留。':'Clear the current 8766 settings and previously encrypted keys? Existing research and ledgers will be retained.'))return
  working(true)
  try{await post('models',{forget:true});say(lang==='zh'?'配置已清除':'Settings cleared');await reload()}
  catch(e){say(String(e))}finally{working(false)}
 }
 return <article id="models" className="keysetup">
 <h3>{lang==='zh'?'模型配置':'Model Setup'}　{d.models.length}/3</h3>
 <p>OpenAI · {s.proxy?(lang==='zh'?'已指定代理':'Proxy configured'):(lang==='zh'?'缺代理，禁止直连':'No proxy; direct connection blocked')}　 DeepSeek / Kimi · {lang==='zh'?'直连':'Direct'}</p>
 <small>{s.auto?(lang==='zh'?'固定窗口自动研究已开':'Scheduled research enabled'):(lang==='zh'?'未开启定时付费研究':'Scheduled paid research disabled')}　{s.error?(lang==='zh'?'加密配置未能读取':'Could not read encrypted settings'):s.saved?(lang==='zh'?'已为当前 Windows 用户加密保存':'Encrypted for the current Windows user'):(lang==='zh'?'未保存到磁盘':'Not saved to disk')}</small>
 <details open={!d.models.length}><summary>{lang==='zh'?'配置或更换三家模型':'Configure or Change Models'}</summary>
 <p>{lang==='zh'?'请在本机填写密钥。可先读取各自的目录，再核对型号和每百万 Token 最高人民币单价。单价沿用此前提供的预算估计。':'Enter keys locally. Load each catalog, then verify the model and maximum RMB price per million tokens. Prices retain the earlier budget estimates.'}</p>
 <form autoComplete="off" onSubmit={e=>{e.preventDefault();submit(e.currentTarget)}}>
 {configs.map(([k,label,model,price])=><fieldset disabled={busy} key={k}><legend>{label}</legend>
 <label>API Key<input required minLength={8} maxLength={2048} name={k} type="password" autoComplete="new-password" placeholder={lang==='zh'?'仅在此输入':'Local input only'} /></label>
 <button className="soft" type="button" onClick={e=>query(k,e.currentTarget.form!)}>{lang==='zh'?'读取目录':'Load Catalog'}</button>
 <label>{lang==='zh'?'模型 ID':'Model ID'}{ids[k]?.length?<select name={k+'model'} defaultValue={ids[k].includes(model)?model:''} required>
 <option value="">{lang==='zh'?'请选择型号':'Select a model'}</option>{ids[k].map((x:string)=><option key={x}>{x}</option>)}</select>:
 <input required name={k+'model'} defaultValue={model} placeholder={lang==='zh'?'读取目录后选择':'Load catalog to select'} autoComplete="off"/>}</label>
 <label>{lang==='zh'?'元 / 百万 Token':'RMB / million tokens'}<input type="number" name={k+'rate'} step="any" min="0.000001" required defaultValue={price}/></label>
 </fieldset>)}
 <p><label><input name="save" type="checkbox" defaultChecked={s.saved} disabled={busy}/> {lang==='zh'?'用当前 Windows 账户加密保存，登录后自动加载':'Encrypt for this Windows account and load after sign-in'}</label></p>
 <button disabled={busy||d.busy||!s.proxy}>{lang==='zh'?'核验目录并启用':'Verify Catalogs & Enable'}</button>
 <small>　{lang==='zh'?'只查询目录，不测试付费对话。启用后手动刷新投研会计费。':'Catalog queries only; no paid conversation test. Manual research refresh may incur charges after setup.'}</small>
 </form></details>
 {(d.models.length>0||s.saved)&&<button className="soft" disabled={busy||d.busy} onClick={forget}>{lang==='zh'?'清除 8766 配置':'Clear 8766 Settings'}</button>}
 <p role="status">{note}</p></article>
}
