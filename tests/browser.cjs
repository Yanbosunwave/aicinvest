const { chromium } = require('../.state/browser/node_modules/playwright-core')
;(async()=>{
const browser=await chromium.launch({channel:'msedge',headless:true})
try{
const page=await browser.newPage({viewport:{width:1440,height:960}})
page.setDefaultTimeout(8000)
page.on('pageerror',e=>{console.error(e);process.exitCode=1})
async function assertEnglishText(label){
 const lines=await page.evaluate(()=>{
  const out=[],walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT)
  let node
  while(node=walker.nextNode()){
   if(!/[\u3400-\u9fff]/.test(node.nodeValue||''))continue
   const el=node.parentElement
   if(!el||el.closest('[data-original-text],.language,script,style')||!el.checkVisibility()||!(node.nodeValue||'').trim())continue
   const range=document.createRange();range.selectNode(node)
   if(!range.getBoundingClientRect().width)continue
   out.push((node.nodeValue||'').trim().replace(/\s+/g,' ').slice(0,240))
  }
  return [...new Set(out)]
 })
 if(lines.length)throw Error('Unexplained Chinese in English view '+label+': '+lines.join(' | '))
}
await page.goto(process.env.AIC_TEST_URL||'http://127.0.0.1:8766/')
await page.waitForSelector('article')
await page.locator('.legal-disclaimer').waitFor()
if(await page.locator('h1').innerText()!=='Investment Dashboard')throw Error('English default')
if(!(await page.locator('.legal-disclaimer').innerText()).includes('investment research and paper trading only'))throw Error('English legal disclaimer')
await page.waitForTimeout(800)
if(await page.locator('nav button').count()!==12)throw Error('unexpected number of nav links')
await page.getByRole('button',{name:'Agent Operations'}).waitFor()
await page.screenshot({path:'.state/home-en.png'})
for(let i=0;i<12;i++){
 await page.locator('nav button').nth(i).click()
 await page.waitForTimeout(150)
 await assertEnglishText('live page '+i)
 if(i===11){
  await page.locator('.department-logic').evaluateAll(items=>items.forEach(x=>x.open=true))
  await assertEnglishText('expanded department rules')
 }
 if(i===6&&await page.locator('.voice details[open]').count())throw Error('English model originals must start collapsed')
}
await page.locator('nav button').first().click()
await page.getByRole('button',{name:'切换为中文'}).click()
await page.getByRole('button',{name:'Agent 管理'}).waitFor()
await page.reload()
await page.locator('.legal-disclaimer').waitFor()
if(await page.locator('h1').innerText()!=='投资驾驶舱')throw Error('Chinese persistence')
if(!(await page.locator('.legal-disclaimer').innerText()).includes('不构成证券投资咨询'))throw Error('legal disclaimer')
if(await page.evaluate(()=>localStorage.getItem('aic-lang'))!=='zh')throw Error('language storage')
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
await page.getByRole('button',{name:'风险管理',exact:true}).click()
await page.locator('.risk-console').waitFor()
if(await page.locator('.risk-book').count()!==2)throw Error('demo risk books')
if(/NaN|undefined/.test(await page.locator('.risk-console').innerText()))throw Error('invalid demo risk')
await page.locator('.risk-exposure summary').first().click()
if(await page.locator('.risk-exposure').first().locator('tbody tr').count()!==3)throw Error('demo exposures')
await page.getByRole('button',{name:'模拟交易',exact:true}).click()
await page.locator('.trade-guide').waitFor()
if(await page.locator('.trade-paths>div').count()!==3)throw Error('demo trading paths')
if(await page.locator('.fill-ledger tbody tr').count()!==3)throw Error('demo fills')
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
await page.getByRole('button',{name:'Switch to English'}).click()
if(await page.evaluate(()=>document.documentElement.lang)!=='en')throw Error('English language attribute')
const englishTitles=['Investment Dashboard','Tech Radar','Industry Research','Company Profiles','Industry Maps','Research Library','Investment Committee','Risk Management','Paper Trading','Investment Review','Valuation & Earnings','Agent Operations']
for(const width of [390,768,1024,1366]){
 await page.setViewportSize({width,height:900})
 for(let i=0;i<12;i++){
  await page.locator('nav button').nth(i).click()
  if(await page.locator('h1').innerText()!==englishTitles[i])throw Error('English title '+i)
  await page.waitForTimeout(100)
  await assertEnglishText('demo '+width+' page '+i)
  if(i===6&&await page.locator('.voice details[open]').count())throw Error('Demo model originals must start collapsed')
  if(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth+2))throw Error('English overflow '+width+' / '+i)
  if(width===390&&i===0)await page.screenshot({path:'.state/mobile-en.png',fullPage:true})
  if(width===1366&&i===0)await page.screenshot({path:'.state/desktop-en.png',fullPage:true})
 }
}
await page.locator('nav button').first().click()
await page.reload()
await page.getByRole('button',{name:'Agent Operations'}).waitFor()
if(await page.evaluate(()=>localStorage.getItem('aic-lang'))!=='en')throw Error('English persistence')
}finally{await browser.close()}
})()
