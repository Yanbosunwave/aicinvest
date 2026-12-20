const {chromium}=require('../.state/browser/node_modules/playwright-core')
;(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true})
 try{
 const p=await browser.newPage()
 await p.addInitScript(()=>localStorage.setItem('aic-lang','zh'))
 await p.goto('http://127.0.0.1:8766/#models')
 await p.waitForSelector('#models')
 if(await p.locator('#models input[type=password]').count()!==3)throw Error('inputs')
 for(const width of [1440,390]){
  await p.setViewportSize({width,height:880})
  const info=await p.evaluate(()=>({title:document.querySelector('#models h3').textContent,proxy:document.querySelector('#models p').textContent,overflow:document.documentElement.scrollWidth>innerWidth+2}))
  console.log(width,info)
  if(info.overflow)throw Error('overflow')
 }
 }finally{await browser.close()}
})()
