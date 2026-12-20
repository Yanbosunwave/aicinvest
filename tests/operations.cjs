const {chromium}=require('../.state/browser/node_modules/playwright-core')
;(async()=>{
const b=await chromium.launch({channel:'msedge',headless:true})
try{
 const p=await b.newPage({viewport:{width:1440,height:980}})
 await p.addInitScript(()=>localStorage.setItem('aic-lang','zh'))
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
 await p.locator('nav').getByRole('button',{name:'风险管理'}).click()
 await p.locator('.risk-console').waitFor()
 if(await p.locator('.risk-book').count()!==2)throw Error('risk books')
 if(await p.locator('.risk-raw pre').isVisible())throw Error('raw risk visible')
 if((await p.locator('.risk-limits tbody tr').count())!==8)throw Error('risk limits')
 await p.screenshot({path:'.state/risk.png'})
 await p.locator('nav').getByRole('button',{name:'模拟交易'}).click()
 await p.locator('.trade-guide').waitFor()
 if(await p.locator('.trade-paths>div').count()!==3)throw Error('trading paths')
 await p.locator('.launch-compliance summary').click()
 await p.getByText(/投顾及荐股软件/).waitFor()
 await p.screenshot({path:'.state/trade-guide.png'})
 for(const w of [375,768,1440]){
  await p.setViewportSize({width:w,height:930})
  for(const i of ['Agent 管理','投资复盘','模拟交易','风险管理','投资委员会','投资驾驶舱']){
   await p.locator('nav').getByRole('button',{name:i}).click()
   await p.locator('.ops article').first().waitFor()
   if(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2))throw Error('overflow '+w+' / '+i)
  }
 }
 const fixture=await b.newPage({viewport:{width:1280,height:900}})
 await fixture.addInitScript(()=>localStorage.setItem('aic-lang','zh'))
 await fixture.route('**/api/desk?mode=live',async route=>{
  const response=await route.fetch(),data=await response.json()
  const base={sleeve:'核心',created:'2026-12-19T10:00:00+08:00',due:'2026-12-20T09:30:00+08:00',source:'browser-fixture',reason:'浏览器显示样例',epoch:'fixture'}
  data.paper.orders=[
   {...base,id:'a'.repeat(64),t:'300308',qty:3000,AI:{qty:3000,status:'待开盘'},CIO:{qty:0,status:'待审批'}},
   {...base,id:'b'.repeat(64),t:'00981',qty:-1000,AI:{qty:-1000,status:'未授权失效'},CIO:{qty:0,status:'待审批'}}
  ]
  await route.fulfill({response,json:data})
 })
 await fixture.goto(process.env.AIC_TEST_URL||'http://127.0.0.1:8766')
 await fixture.getByRole('button',{name:'模拟交易',exact:true}).click()
 await fixture.locator('.order-card').first().waitFor()
 if(await fixture.locator('.order-card').count()!==2)throw Error('order fixtures')
 const sell=fixture.locator('.order-card').filter({hasText:'模拟卖出'})
 if(await sell.getByLabel('审批股数').inputValue()!=='1000')throw Error('sell quantity sign')
 await sell.getByLabel('审批股数').fill('500')
 await sell.getByRole('button',{name:'批准模拟卖出'}).waitFor()
 if(await fixture.locator('.order-card').filter({hasText:'模拟买入'}).getByLabel('审批股数').inputValue()!=='3000')throw Error('buy quantity')
 await fixture.screenshot({path:'.state/order-approval.png',fullPage:true})
 await fixture.close()
 console.log('Operations panels OK')
}finally{await b.close()}
})()
