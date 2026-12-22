import assert from 'node:assert/strict'
import {join} from 'node:path'

// This runner only accepts the ephemeral local production-profile container from cloud.mjs.
export async function checkEvaluator(browser,url,privateProject){
  assert.match(url,/^http:\/\/127\.0\.0\.1:\d+$/)
  const page=await browser.newPage({viewport:{width:1440,height:900},permissions:['clipboard-read','clipboard-write']})
  const button=name=>page.getByRole('button',{name,exact:true})
  const screenshot=async name=>{
    if(process.env.SUPPORTOPS_CAPTURE_DIR)await page.screenshot({path:join(process.env.SUPPORTOPS_CAPTURE_DIR,name+'.png'),fullPage:true})
  }
  const username=page.locator('input[name=username]'),password=page.locator('input[name=password]')
  await page.goto(url+'/?project='+privateProject)
  await page.getByRole('heading',{name:'Evaluator Demo Access'}).waitFor()
  assert.equal((await page.request.get(url+'/api/evaluator')).status(),401)
  const anon=await (await page.request.get(url+'/api/session')).json()
  assert.equal(anon.demoAccess.username,'evaluator')
  assert.match(anon.demoAccess.password,/^[A-Za-z0-9_-]{20}$/)
  for(const [width,height] of [[1440,900],[820,750],[390,844],[320,640]]){
    await page.setViewportSize({width,height})
    const layout=await page.evaluate(()=>{
      const a=document.querySelector('form').getBoundingClientRect()
      const b=document.querySelector('.demoAccess').getBoundingClientRect()
      return {overflow:document.documentElement.scrollWidth>innerWidth,stacked:b.top>=a.bottom,beside:b.left>=a.right}
    })
    assert.ok(!layout.overflow && (width>780?layout.beside:layout.stacked),'Layout at '+width)
    if(width===1440||width===390)await screenshot('login-'+width)
  }
  await page.setViewportSize({width:390,height:844})
  await button('Show demo password').click()
  assert.ok(await page.locator('.demoCredentials code').last().textContent()===anon.demoAccess.password)
  await button('Hide demo password').click()
  assert.ok(!(await page.locator('.demoCredentials').innerText()).includes(anon.demoAccess.password))
  for(const key of ['username','password']){
    await button('Copy '+key).click()
    await page.getByRole('status').filter({hasText:key+' copied'}).waitFor({timeout:4000})
    assert.ok(await page.evaluate(()=>navigator.clipboard.readText())===anon.demoAccess[key])
  }
  await button('Explore Demo Account').click()
  assert.ok(await username.inputValue()==='evaluator' && await password.inputValue()===anon.demoAccess.password)
  assert.equal((await (await page.request.get(url+'/api/session')).json()).username,'')
  assert.ok(await button('Sign in').evaluate(el=>el===document.activeElement))
  await button('Sign in').click()
  await page.getByRole('heading',{name:'Overview'}).waitFor()
  await page.getByRole('status').filter({hasText:/restricted demonstration/}).waitFor()
  await screenshot('overview-mobile')
  // Use Chromium itself so that secure loopback cookies follow the browser's rules.
  const session=target=>target.evaluate(async()=>(await fetch('/api/session')).json())
  const current=await session(page)
  assert.ok(current.evaluator && current.role==='AUDITOR' && !current.demoAccess && !Object.keys(current.accounts).length,'Restricted session')
  const preview=await page.evaluate(async()=>(await fetch('/api/evaluator')).json())
  assert.ok(!preview.live && !preview.bridge && !preview.gemini && !preview.project.modelAccess,'External operations disabled')
  assert.ok(preview.project.id==='sample' && preview.project.tickets.length===5 && !JSON.stringify(preview).includes(privateProject),'Sample only')
  assert.ok(preview.project.members.length===0 && preview.project.services.every(s=>!s.repo),'No real members or source')
  const base='/api/projects',project=base+'/'+privateProject
  const status=(target,path,csrf)=>target.evaluate(async({path,csrf})=>(await fetch(path,csrf?{method:'POST',headers:{'X-CSRF-TOKEN':csrf,'Content-Type':'application/json'},body:'{}'}:{})).status,{path,csrf})
  for(const path of [base,project,base+'/sample'])assert.equal(await status(page,path),403,'GET '+path)
  for(const path of [base,project+'/settings',project+'/services',project+'/tickets',project+'/tickets/1042',project+'/sync',project+'/knowledge','/api/inbound/test','/api/evaluator']){
    assert.equal(await status(page,path,current.csrf),403,'POST '+path)
  }
  await page.setViewportSize({width:1366,height:820})
  await screenshot('overview-desktop')
  assert.equal(await button('Project settings').count(),0)
  await button('Tickets').click()
  assert.equal(await button('New ticket').count(),0)
  await page.getByText('Checkout returns 503 after a release',{exact:true}).first().click()
  await page.getByText('Restore the gateway readiness path.',{exact:true}).waitFor()
  assert.equal(await button('Approve production').count(),0)
  await button('Runs').click()
  await page.getByText(/Sample DEV run reproduced/).waitFor()
  const other=await browser.newPage()
  try{
    await other.goto(url)
    const s=await session(other)
    assert.ok(!s.username && s.csrf!==current.csrf,'Separate anonymous visitor')
    const login=pass=>other.evaluate(async({pass,csrf})=>(await fetch('/api/login',{method:'POST',headers:{'X-CSRF-TOKEN':csrf},body:new URLSearchParams({username:'evaluator',password:pass})})).status,{pass,csrf:s.csrf})
    assert.equal(await login('wrong'),401)
    assert.equal(await login(s.demoAccess.password),204)
    assert.equal(await status(other,'/api/evaluator'),200)
    await button('Account menu').click()
    await button('Sign out').click()
    await button('Explore Demo Account').waitFor()
    assert.equal(await status(page,'/api/evaluator'),401)
    assert.equal(await status(other,'/api/evaluator'),200)
  }finally{await other.close();await page.close()}
  console.log('PASS evaluator card, copy and reveal, four widths, manual submit, independent sessions, sample-only data and write denials')
}
