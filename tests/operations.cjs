const {chromium}=require('../.state/browser/node_modules/playwright-core')
;(async()=>{
const b=await chromium.launch({channel:'msedge',headless:true})
try{
 const p=await b.newPage({viewport:{width:1440,height:980}})
 p.on('pageerror',e=>{console.error(e);process.exitCode=1})
 await p.goto(process.env.AIC_TEST_URL||'http://127.0.0.1:8766')
 await p.locator('.dispatch > details > summary').click()
 await p.getByRole('button',{name:/市场监测/}).click()
 await p.locator('.org').waitFor()
 if(await p.locator('.org>div').count()!==8)throw Error('departments')
 await p.locator('.observation').waitFor()
 if(await p.locator('.sector-review>div').count()!==8)throw Error('observation sectors')
 const logic=p.locator('.department-logic')
 if(await logic.count()!==8)throw Error('department logic')
 await logic.nth(2).locator('summary').click()
 if(await logic.nth(2).locator('.postlogic>div').count()!==4)throw Error('research posts')
 await logic.nth(2).getByText(/五年 FCFF/).first().waitFor()
 await p.screenshot({path:'.state/monitor.png'})
 if(await p.locator('.oplist summary').count()){
  await p.locator('.oplist summary').first().click()
  await p.locator('.trail').first().waitFor()
 }
 for(const w of [375,768,1440]){
  await p.setViewportSize({width:w,height:930})
  for(const i of ['Agent 管理','投资复盘','模拟交易','风险管理','投资委员会','投资驾驶舱']){
   await p.locator('nav').getByRole('button',{name:i}).click()
   await p.locator('.ops article').first().waitFor()
   if(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2))throw Error('overflow '+w+' / '+i)
  }
 }
 console.log('Operations panels OK')
}finally{await b.close()}
})()
