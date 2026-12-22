import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {description} from './fixtures/gateway.mjs'
const title='Checkout returns 503 after the gateway release'
const button=(p,name)=>p.getByRole('button',{name,exact:true})
const click=async(p,label)=>button(p,label).click()
async function decide(p,label,note){
 await click(p,label)
 const dialog=p.getByRole('dialog')
 await dialog.locator('[name=note]').fill(note)
 await click(dialog,label)
 await dialog.waitFor({state:'hidden'})
}
async function waitState(p,status){
 await p.locator('.ticketHeading .pill').filter({hasText:status}).first().waitFor({timeout:22000})
}
export async function browserSuite(test,env,api){
 const browser=await chromium.launch({headless:true})
 const errors=[]
 async function page(role,mobile=false){
    const c=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1440,height:960}})
    await c.route('**/*',route=>new URL(route.request().url()).origin===env.url?route.continue():route.abort())
    const p=await c.newPage()
    p.setDefaultTimeout(10500)
    p.on('pageerror',err=>errors.push(err.name))
    await p.goto(env.url)
    await p.locator('[name=username]').fill('qa.'+role)
    await p.locator('[name=password]').fill(env.secrets[role])
    await click(p,'Sign in')
    await p.getByRole('heading',{name:'Tickets',exact:true}).waitFor()
    return p
 }
 async function ticket(role){
    const p=await page(role)
    await p.getByText(title,{exact:true}).first().click()
    await p.locator('.ticketHeading').waitFor()
    return p
 }
 try{
   await test('Chromium desktop · sign in, raise ticket and report failed advice',async()=>{
      const p=await page('requester')
      await click(p,'New ticket')
      const form=p.getByRole('dialog')
      await form.locator('[name=title]').fill(title)
      await form.locator('[name=service]').selectOption('Checkout gateway')
      await form.locator('[name=priority]').selectOption('P2')
      await form.locator('[name=description]').fill(description)
      await click(form,'Create ticket')
      await waitState(p,'Investigating')
      await click(p,'Suggest solution')
      await waitState(p,'Advice offered')
      await decide(p,'Still affected','The same synthetic checkout fails in another browser.')
      await waitState(p,'Needs investigation')
   })
   await test('Chromium support · inspect board and submit a patch for review',async()=>{
      const p=await page('support')
      await click(p,'Board view')
      await p.locator('.board').waitFor()
      await p.getByText(title,{exact:true}).first().click()
      await click(p,'Prepare change')
      await waitState(p,'DEV review')
      await p.locator('pre').filter({hasText:'+readiness=/readyz'}).waitFor()
      await p.screenshot({path:'reports/01-proposal.png',fullPage:true})
      assert.equal(await button(p,'Approve DEV test').count(),0)
   })
   await test('Chromium tester · approve DEV and record independent validation',async()=>{
      const p=await ticket('tester')
      await decide(p,'Approve DEV test','Allow isolated fixture execution.')
      await waitState(p,'DEV validation')
      await p.locator('.run').getByText(/Reproduced 503/).waitFor()
      await p.screenshot({path:'reports/02-dev.png',fullPage:true})
      await decide(p,'Verify DEV result','DEV passed both the original checkout and control.')
      await waitState(p,'Production review')
   })
   await test('Chromium release · promote locally with the reviewer role',async()=>{
      const p=await ticket('release')
      await decide(p,'Approve production','Approve only the same artifact in the loopback simulator.')
      await waitState(p,'Confirm recovery')
      assert.equal(await p.locator('.run').count(),2)
      await p.screenshot({path:'reports/03-release.png',fullPage:true})
   })
   await test('Chromium requester · confirm recovery and inspect mobile ticket',async()=>{
      const p=await ticket('requester')
      await decide(p,'Confirm resolution','Restored in our test environment.')
      await waitState(p,'Closed')
      const m=await page('requester',true)
      await m.getByRole('searchbox').or(m.locator('input[placeholder="Filter by keyword or ID"]')).first().fill('after the gateway release')
      await m.getByText(title,{exact:true}).first().click()
      await waitState(m,'Closed')
      assert.ok(await m.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),'Mobile document overflows')
      await m.screenshot({path:'reports/04-mobile.png',fullPage:true})
   })
   await test('Chromium auditor · validate read-only navigation and escalation brief',async()=>{
      const p=await page('auditor')
      assert.equal(await button(p,'New ticket').count(),0)
      await p.getByText('Escalation demonstration',{exact:true}).first().click()
      await p.locator('pre.brief').filter({hasText:'#3'}).waitFor()
      await p.screenshot({path:'reports/05-handoff.png',fullPage:true})
      await click(p,'Audit log')
      await p.getByRole('heading',{name:'Audit log'}).waitFor()
      assert.deepEqual(errors,[])
      assert.equal((await api.view()).tickets.find(t=>t.title===title).status,'Closed')
   })
 } finally {await browser.close()}
}
