const {chromium}=require('../.state/browser/node_modules/playwright-core')
const {pathToFileURL}=require('node:url')
;(async()=>{
 const b=await chromium.launch({channel:'msedge',headless:true})
 try{
 const p=await b.newPage()
 await p.goto(pathToFileURL('report/研究简报.html').href)
 await p.pdf({path:'report/研究简报.pdf',format:'A4',printBackground:true,preferCSSPageSize:true})
 }finally{await b.close()}
})()
