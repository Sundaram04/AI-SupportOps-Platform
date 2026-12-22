// Invoked only by the explicit CheckHarbor command. Sign-ins use the local pilot, never the demo.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const origin='http://127.0.0.1:8096'
const passwords=JSON.parse(readFileSync(0,'utf8').replace(/^\uFEFF/,''))
const browser=await chromium.launch({headless:true})
let step='Start', ticket=''
try {
  const p=await browser.newPage({viewport:{width:1440,height:960},serviceWorkers:'block'})
  await p.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort())
  p.setDefaultTimeout(16000)
  const button=(name,scope=p)=>scope.getByRole('button',{name,exact:true})
  const status=async name=>{
    step='Wait for '+name
    await p.locator('.ticketHeading .pill').filter({hasText:name}).first().waitFor({timeout:48000})
    console.log(ticket,name)
  }
  async function login(role,change=false){
    step='Sign in as '+role
    const username='pilot.'+role
    if(change)await button('Sign in as '+username).click()
    await p.locator('select[name=username]').waitFor()
    assert.equal(await p.locator('select[name=username]').inputValue(),username)
    await p.locator('input[name=password]').fill(passwords[username])
    await button('Sign in').click()
    await p.getByRole('region',{name:'Harbor Checkout guide'}).waitFor()
    if(change)assert.ok((await p.locator('.ticketHeading small').first().innerText()).includes(ticket))
  }
  async function decide(name,note){
    step=name
    await button(name).click()
    const dlg=p.getByRole('dialog')
    await dlg.locator('[name=note]').fill(note)
    await button(name,dlg).click()
    await dlg.waitFor({state:'hidden'})
  }
  await p.goto(origin+'/?project=harbor-checkout')
  await login('requester')
  step='Start fresh incident'
  await button('Create scenario').click()
  await p.locator('.ticketHeading').waitFor()
  ticket=(await p.locator('.ticketHeading small').first().innerText()).match(/INC-\d+/)[0]
  assert.notEqual(ticket,'INC-1042')
  await status('Investigating')
  await button('Suggest solution').click()
  await status('Advice offered')
  await decide('Still affected','Synthetic checkout still returns 503 in a separate browser.')
  await status('Needs investigation')
  await login('support',true)
  await button('Prepare change').click()
  await status('DEV review')
  await p.locator('pre').filter({hasText:'+readiness=/readyz'}).waitFor()
  await login('tester',true)
  await decide('Approve DEV test','Local pilot verification. Only the checkout fixture is authorised.')
  await status('DEV validation')
  await p.locator('.run').getByText(/reproduced checkout 503/).waitFor()
  const digest=await p.locator('.run code').first().innerText()
  assert.match(digest,/^sha256:[0-9a-f]{64}$/)
  await decide('Verify DEV result','The isolated checkout and control both returned 200.')
  await status('Production review')
  await login('release',true)
  await decide('Approve production','Simulate the exact DEV artifact on this PC only.')
  await status('Confirm recovery')
  assert.deepEqual(await p.locator('.run code').allTextContents(),[digest,digest])
  await login('requester',true)
  await decide('Confirm resolution','Automated Harbor pilot verification. Local simulation passed.')
  await status('Closed')
  await button('Account menu').click()
  await button('Sign out').click()
  await button('Sign in').waitFor()
  console.log('Verified Gemini proposals, separate role sign-ins and matching simulated deployment digest for '+ticket)
} catch(err) {
  console.error('Pilot UI verification stopped during '+step+' for '+ticket+' ('+err.name+').')
  process.exitCode=1
} finally {
  await browser.close()
}
