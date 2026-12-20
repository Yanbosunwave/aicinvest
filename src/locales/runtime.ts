export function runtimeEn(text:string,exact:(s:string)=>string):string{
 let m=text.match(/^(.+?) · (\d+) 家 · 未配置模型，未发起审议 · (.+)$/)
 if(m)return `${m[1]} · ${m[2]} companies · Models not configured; no review initiated · ${m[3]}`
 m=text.match(/^(.+?) · (\d+) 家 · 模型回复 (\d+\/\d+) · (.+)$/)
 if(m)return `${m[1]} · ${m[2]} companies · Model responses ${m[3]} · ${m[4]}`
 m=text.match(/^(\S+) (\d{4}-\d{2}-\d{2}) (主源缺收盘，前收和区间核对后取腾讯收盘，调整价留空|开收盘一致，区间高低价用腾讯|腾讯期末收盘一致|单日变化超过 35%，腾讯前后收盘一致，原因未核实)$/)
 if(m){const notes:Record<string,string>={'主源缺收盘，前收和区间核对后取腾讯收盘，调整价留空':'Primary source missing the close; Tencent close used after checking the previous close and range. Adjusted price left blank.','开收盘一致，区间高低价用腾讯':'Open and close match; Tencent used for the intraday high and low.','腾讯期末收盘一致':'Tencent closing price matches at period end.','单日变化超过 35%，腾讯前后收盘一致，原因未核实':'Daily move exceeds 35%; Tencent closes before and after match. Cause unverified.'};return `${m[1]} ${m[2]} ${notes[m[3]]}`}
 m=text.match(/^(\d{4}-\d{2}-\d{2}) 至 (\d{4}-\d{2}-\d{2})(?:（本地摘录）)?$/)
 if(m)return `${m[1]} to ${m[2]}${text.includes('本地摘录')?' (local extract)':''}`
 m=text.match(/^(\d+) 家$/)
 if(m)return `${m[1]} companies`
 m=text.match(/^([A-Z]\d{2}) (.+)$/)
 if(m){const name=exact(m[2]);if(name!==m[2])return `${m[1]} ${name}`}
 m=text.match(/^(\S+?)报价或汇率缺失$/)
 if(m)return `${m[1]}: quote or FX rate missing`
 m=text.match(/^(.+?)超限$/)
 if(m){const name=exact(m[1]);if(name!==m[1])return `${name} exceeds its limit`}
 m=text.match(/^缺(.+)$/)
 if(m){const parts=m[1].split('、'),translated=parts.map(exact);if(translated.every((x,i)=>x!==parts[i]))return 'Missing '+translated.join(', ')}
 if(text.includes('，')&&/只证券|重大事件|要闻|审议|模拟|持仓|采集|工作记录/.test(text)){
  const translated=text.replace(/。$/,'').split('，').map(part=>{
   let x=part.match(/^(?:本期)?跟踪(\d+)只证券$/);if(x)return `Tracking ${x[1]} securities`
   x=part.match(/^(?:新增)?(\d+)项(?:重要事件|要闻)$/);if(x)return `${x[1]} new important events`
   x=part.match(/^(\d+)只(?:完成审议|已审)$/);if(x)return `${x[1]} companies fully reviewed`
   x=part.match(/^模拟成交(\d+)笔$/);if(x)return `${x[1]} paper fills`
   const phrases:Record<string,string>={'本期行情覆盖待核':'Market coverage unverified','未见新重大事件':'No new major events','事件监测缺报':'Event monitoring missing','审议未齐':'Reviews incomplete','本期未发起模型审议':'No model review initiated','另有缺签':'additional approvals missing','模拟未成交':'No paper fills','撮合缺报':'Execution report missing','曾触发组合风险预警':'Portfolio risk warning triggered','已查持仓':'Positions checked','持仓检查缺报':'Position check missing','有调用异常':'Call exceptions recorded','有采集异常':'Collection exceptions recorded','详见当日工作记录':'See the daily work record'}
   return phrases[part]||part
  })
  if(translated.every(x=>!/\p{Script=Han}/u.test(x)))return translated.join('; ')+'.'
 }
 return text
}
