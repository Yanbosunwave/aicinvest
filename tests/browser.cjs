const { chromium } = require('../.state/browser/node_modules/playwright-core')
;(async()=>{
const browser=await chromium.launch({channel:'msedge',headless:true})
try{
const page=await browser.newPage({viewport:{width:1440,height:960}})
page.setDefaultTimeout(8000)
page.on('pageerror',e=>{console.error(e);process.exitCode=1})
await page.goto(process.env.AIC_TEST_URL||'http://127.0.0.1:8765/')
await page.waitForSelector('article')
await page.waitForTimeout(800)
await page.screenshot({path:'.state/home.png'})
for(let i=0;i<9;i++){
 await page.locator('nav button').nth(i).click()
 console.log(await page.locator('h1').textContent())
}
await page.locator('header select').selectOption('demo')
await page.getByText('问投资助理').click()
await page.fill('textarea','NVDA')
await page.locator('section button').last().click()
await page.waitForSelector('section p:has-text("NVDA")')
await page.setViewportSize({width:390,height:844})
await page.locator('section button').first().click()
await page.locator('nav button').first().click()
await page.screenshot({path:'.state/mobile.png'})
}finally{await browser.close()}
})()
