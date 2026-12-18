const {chromium}=require('../.state/browser/node_modules/playwright-core')
const {pathToFileURL}=require('node:url')
;(async()=>{
 const b=await chromium.launch({channel:'msedge',headless:true})
 try{
 const p=await b.newPage()
 const base=['项目说明','三个月观察-20261218'].includes(process.argv[2])?process.argv[2]:'研究简报'
 await p.goto(pathToFileURL('report/'+base+'.html').href)
 await p.pdf({path:'report/'+base+'.pdf',format:'A4',printBackground:true,preferCSSPageSize:true})
 }finally{await b.close()}
})()
