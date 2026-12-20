const {chromium}=require('../.state/browser/node_modules/playwright-core')
const assert=require('node:assert/strict')
const graphs=require('../src/chains.json')
;(async()=>{
 const b=await chromium.launch({channel:'msedge',headless:true})
 try{
 const p=await b.newPage({viewport:{width:1440,height:960},hasTouch:true})
 await p.addInitScript(()=>localStorage.setItem('aic-lang','zh'))
 p.setDefaultTimeout(12000)
 p.on('pageerror',e=>{console.error(e);process.exitCode=1})
 const base=process.env.AIC_TEST_URL||'http://127.0.0.1:8766/'
 const nav=name=>p.locator('nav').getByRole('button',{name,exact:true}).click()
 const tip=p.getByRole('tooltip')
 const snap=async name=>p.screenshot({path:'.state/'+name+'.png'})
 await p.goto(base)
 const mini=p.locator('.focusitem .quoteTrace').first()
 await mini.hover()
 console.log('mini',await tip.innerText())
 await nav('产业链图谱')
 for(const g of graphs){
  await p.locator('.ctabs').getByRole('button',{name:g.id,exact:true}).click()
  assert.equal(await p.locator('.chainmap button').count(),6)
  for(const [i,n] of g.nodes.entries()){
   await p.locator('[data-node="'+i+'"]').click()
   assert.equal(await p.locator('.nodeinfo h2').innerText(),n.name)
   assert.equal(await p.locator('.cticker').count(),n.tickers.length)
  }
 }
 await p.locator('.ctabs').getByText('光通信',{exact:true}).click()
 await p.locator('[data-node="2"]').click()
 const nodes=await p.locator('.chainmap button').evaluateAll(all=>all.map(x=>x.getBoundingClientRect()))
 assert(nodes.every(n=>n.width>200)&&nodes[0].left===nodes[1].left&&nodes[0].top===nodes[2].top,'map alignment')
 await snap('chain')
 await p.locator('.cticker').first().click()
 assert.match(await p.locator('.filedetail h2').innerText(),/中际旭创/)
 const bars=(await (await p.request.get(new URL('/profiles.json',base).href)).json()).history.series['300308']
 const plot=p.locator('.filechart .quoteTrace')
 await plot.scrollIntoViewIfNeeded()
 const box=await plot.boundingBox()
 const check=async i=>{
   const value=await tip.innerText()
   assert(value.includes(bars[i][0])&&value.includes(bars[i][1].toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:4}))&&value.includes('人民币'),value)
 }
 for(const i of [0,bars.length-1,Math.floor(bars.length/2)]){
  await p.mouse.move(box.x+Math.max(1,Math.min(box.width-1,box.width*i/(bars.length-1))),box.y+box.height*.5)
  await check(i)
 }
 await snap('quote')
 await plot.focus()
 await p.keyboard.press('Home')
 await check(0)
 await p.keyboard.press('ArrowRight')
 await check(1)
 await p.keyboard.press('End')
 await check(bars.length-1)
 await p.keyboard.press('Escape')
 await tip.waitFor({state:'hidden'})
 await p.touchscreen.tap(box.x+box.width*.25,box.y+40)
 await check(Math.round((bars.length-1)*.25))
 await nav('科技雷达')
 await p.locator('article table .quoteHover').first().hover()
 console.log('table',await tip.innerText())
 await nav('信息资源库')
 await p.locator('.story').first().waitFor()
 await snap('resources')
 await p.getByLabel('搜索资源').fill('复旦')
 assert.equal(await p.locator('.story').count(),1)
 await p.locator('.story button').first().click()
 assert.match(await p.locator('.nodeinfo h2').innerText(),/DRAM/)
 await p.locator('.mapframe .soft').click()
 assert.equal(await p.locator('.ctabs [aria-pressed=true]').innerText(),'存储')
 await p.locator('.ctoggle button').last().click()
 await p.locator('.story').first().waitFor()
 for(const width of [375,768,1024,1366]){
  await p.setViewportSize({width,height:920})
  for(const n of ['产业链图谱','信息资源库']){
   await nav(n)
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+2),'overflow '+width+n)
   if(width===375)await snap(n==='产业链图谱'?'chainmobile':'newsmobile')
  }
 }
 console.log('48 nodes, filters, quote hover, keyboard, touch and layouts passed')
 }finally{await b.close()}
})()
