const { chromium } = require('../.state/browser/node_modules/playwright-core')
;(async()=>{
const browser=await chromium.launch({channel:'msedge',headless:true})
try{
const page=await browser.newPage({viewport:{width:1440,height:960}})
page.setDefaultTimeout(8000)
page.on('pageerror',e=>{console.error(e);process.exitCode=1})
await page.goto(process.env.AIC_TEST_URL||'http://127.0.0.1:8766/')
await page.waitForSelector('article')
await page.waitForTimeout(800)
if(await page.locator('nav button').count()!==12)throw Error('unexpected number of nav links')
await page.getByRole('button',{name:'Agent 管理'}).waitFor()
await page.screenshot({path:'.state/home.png'})
await page.getByRole('button',{name:'切换浅色'}).click()
await page.waitForTimeout(400)
await page.screenshot({path:'.state/day.png'})
await page.getByRole('button',{name:'切换深色'}).click()
await page.reload()
await page.getByRole('button',{name:'切换浅色'}).waitFor()
if(process.env.AIC_TEST_PANEL){
 await page.locator('.quarterlink').click()
 await page.locator('.sectorgrid button').first().waitFor()
 await page.screenshot({path:'.state/quarter.png'})
 await page.locator('.sectorgrid button').filter({hasText:'机器人'}).click()
 const n=await page.locator('.qtable tbody tr').count()
 if(!n || await page.locator('.qtable tbody tr').filter({hasNotText:'机器人'}).count())throw Error('industry filter')
 await page.locator('.quarter').getByRole('button',{name:'清除筛选'}).click()
 await page.locator('.quarter input').fill('NVDA')
 if(await page.locator('.qtable tbody tr').count()!==1)throw Error('ticker filter')
 await page.locator('.quarter summary').filter({hasText:'英伟达'}).click()
 await page.locator('.quarter p').filter({hasText:'永续增长'}).waitFor()
 for(const width of [375,768,1024,1440]){
  await page.setViewportSize({width,height:960})
  if(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth+2))throw Error('quarter overflow '+width)
 }
 await page.locator('nav button').first().click()
}
await page.locator('.focusitem').first().click()
await page.locator('.voice').first().waitFor()
if(await page.locator('.voice').count()!==5)throw Error('role count')
await page.locator('nav button').first().click()
await page.locator('.rotation button').first().click()
if(!await page.locator('article input').first().inputValue())throw Error('sector search')
for(let i=0;i<12;i++){
 await page.locator('nav button').nth(i).click()
 console.log(await page.locator('h1').textContent())
}
await page.locator('header select').selectOption('demo')
await page.getByText('问投资助理').click()
await page.getByText('本轮为何没有决议？').click()
await page.waitForSelector('section p:has-text("缺少")')
await page.fill('textarea','NVDA')
await page.locator('section button').last().click()
await page.waitForSelector('section p:has-text("NVDA")')
await page.setViewportSize({width:390,height:844})
await page.locator('section button').first().click()
await page.locator('nav button').first().click()
await page.waitForTimeout(350)
await page.screenshot({path:'.state/mobile.png'})
for(const width of [375,768,1024,1366]){
 await page.setViewportSize({width,height:900})
 for(let i=0;i<12;i++){
  await page.locator('nav button').nth(i).click()
  if(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth+2))throw Error('overflow '+width+' / '+i)
 }
}
}finally{await browser.close()}
})()
