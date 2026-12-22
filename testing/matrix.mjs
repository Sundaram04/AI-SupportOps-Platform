import assert from 'node:assert/strict'
import {connect} from './api.mjs'
import {source} from './fixtures/gateway.mjs'
import {browserSuite} from './browser.mjs'

export async function matrix(test,env,api){
 const lab=env.lab
 const {settings,create,read,act,path,sync,until,requester,tester,support,auditor,admin,release,stranger}=api
 const calls=()=>lab.modelCalls.length
 await test('The offline model transport stays on loopback',async()=>assert.ok(calls()>=2))
 await test('Nonmembers, audit-only users and missing CSRF tokens are blocked',async()=>{
   await stranger(path,undefined,403)
   await auditor(path+'/tickets',{title:'Forbidden'},403)
   await support('projects',{name:'Wrong role'},403)
   await requester(path+'/tickets',{title:'Missing CSRF'},403,true)
   assert.equal((await stranger('projects')).length,0)
 })
 await test('Requester visibility and sanitisation of synthetic secrets',async()=>{
   const id=await create('Integration report',{description:'api_key=test_nonsecret_1234 user@demo.invalid'},support)
   assert.equal(await read(id,requester),undefined)
   assert.ok(!JSON.stringify(await read(id)).includes('test_nonsecret_1234'))
   assert.ok(!JSON.stringify(await read(id)).includes('@demo.invalid'))
   assert.deepEqual((await requester(path)).history,[])
   await act(requester,id,'note',0,403)
 })
 await test('GitHub connections outside the allowlist are rejected before any scan',async()=>{
   const original=(await api.view()).services[0]
   await admin(path+'/services',{...original,repo:'fictional/unauthorised'},409)
   assert.equal((await api.view()).services[0].repo,'')
 })
 for(const [name,service,category] of [
   ['Azure subnet packets dropped','Edge network','Public cloud'],
   ['VMware capacity waiting','Compute pool','Private cloud'],
   ['Build pipeline stopped','Build runner','DevOps'],
   ['Browser search delay','Storefront','Development'],
   ['Production outage reported','Checkout gateway','Production support']]){
   await test('Intake routes '+category+' to its owner', async()=>{
     const id=await create(name,{description:'Observed in synthetic monitoring.',service,environment:'QA'})
     const t=await read(id)
     assert.equal(t.category,category);assert.equal(t.owner,service+' team')
     assert.equal(t.attempts.length,0)
   })
 }
 await test('Critical and sensitive cases bypass the model and route immediately',async()=>{
   const start=calls()
   const id=await create('Unavailable application',{priority:'P1'})
   const sensitive=await create('Suspected data breach in the storefront')
   assert.match((await read(id)).contact,/Incident response team/)
   assert.match((await read(sensitive)).contact,/Security response team/)
   assert.equal(await read(sensitive,auditor),undefined)
   await act(requester,id,'suggest',0,409)
   assert.equal(calls(),start)
 })
 await test('Pausing automation prevents model requests',async()=>{
   const id=await create('Pause checkpoint'), before=calls()
   await settings({paused:true})
   try {await act(requester,id,'suggest',0,409);assert.equal(calls(),before)}
   finally{await settings()}
 })
 await test('A duplicate links to the parent and cannot start another remedy',async()=>{
   const parent=await create('Primary incident')
   const child=await create('Second report of the same incident')
   await act(support,child,'link',0,200,{parent})
   assert.equal((await read(child)).parent,parent)
   await act(support,child,'change',0,409)
 })
 await test('Concurrent submissions consume just one remedy',async()=>{
   const id=await create('Concurrent advice submissions'),before=calls()
   const outcomes=await Promise.allSettled([act(requester,id,'suggest',0),act(support,id,'suggest',0)])
   assert.equal(outcomes.filter(x=>x.status==='fulfilled').length,1)
   assert.match(outcomes.find(x=>x.status==='rejected').reason.message,/received 409/)
   assert.equal(calls(),before+1)
   assert.equal((await read(id)).attempts.length,1)
 })
 await test('Malformed model reply stops automation without counting a remedy',async()=>{
    const id=await create('invalid output fixture')
    await act(support,id,'change',0)
    const t=await read(id)
    assert.equal(t.status,'Handoff required');assert.equal(t.attempts.length,0);assert.equal(t.modelCalls,1)
 })
 await test('Per-ticket model budget stops a second call',async()=>{
   await settings({modelLimit:1})
   try{
     const id=await create('One call only')
     await act(requester,id,'suggest',0);await act(requester,id,'failed',1)
     await act(support,id,'change',1)
     const t=await read(id)
     assert.equal(t.modelCalls,1);assert.equal(t.status,'Handoff required')
   }finally{await settings()}
 })
 await test('A reworded duplicate patch is refused before another attempt is spent',async()=>{
    const id=await create('duplicate patch fixture')
    await act(support,id,'change',0)
    await act(tester,id,'reject',1)
    await act(support,id,'change',1)
    const t=await read(id)
    assert.equal(t.status,'Handoff required')
    assert.equal(t.modelCalls,2)
    assert.equal(t.attempts.length,1)
    assert.equal(t.runs.length,0)
 })
 let locked
 await test('Three failures produce a complete escalation and prohibit a fourth attempt',async()=>{
   const id=locked=await create('Escalation demonstration',{description:'Gateway failure. config/route.properties contains profile=experimental. Previous verified route used profile=verified.'})
   await act(requester,id,'suggest',0);await act(requester,id,'failed',1)
   for(const n of [1,2]){await act(support,id,'change',n);await act(tester,id,'reject',n+1)}
   const internal=await read(id)
   assert.notEqual(internal.attempts[1].diff,internal.attempts[2].diff)
   const t=await read(id,requester)
   assert.equal(t.status,'Handoff required');assert.equal(t.attempts.length,3)
   for(const fragment of ['Checkout gateway team','Operations duty','Impact and reproduction','#1','#2','#3','Run history','Production:'])assert.ok(t.handoff.includes(fragment))
   const prior=calls()
   await act(support,id,'change',3,409);assert.equal(calls(),prior)
   return 'Requester received the primary team, backup, initial findings and all three outcomes.'
 })
 await test('Human acceptance, resolution, confirmation and reopening preserve the limit',async()=>{
    await act(support,locked,'accept',3);await act(support,locked,'human-fix',3)
    await act(requester,locked,'confirm',3)
    assert.equal((await read(locked)).status,'Closed')
    await act(requester,locked,'reopen',3);await act(requester,locked,'suggest',3,409)
    assert.equal((await read(locked)).attempts.length,3)
 })
 await test('A changed baseline invalidates pending DEV approval',async()=>{
   const id=await create('Baseline changed')
   await act(support,id,'change',0)
   lab.release='r19'
   try{await sync();await act(tester,id,'approve-dev',1,409);assert.equal((await read(id)).runs.length,0)}
   finally{lab.release='r18';await sync()}
 })
 async function launch(mode,expected,stage='Production'){
   lab.mode=mode
   const id=await create('Job check '+mode,{environment:stage})
   await act(support,id,'change',0);await act(tester,id,'approve-dev',1)
   const t=await until(id,expected)
   lab.mode='pass'
   return t
 }
 await test('A failing DEV control blocks release',async()=>{
    const t=await launch('dev-failure','Needs investigation')
    assert.equal(t.runs[0].state,'Failed')
    await act(release,t.id,'approve-prod',1,409)
 })
 await test('An unverified job identifier escalates without dispatching twice',async()=>{
    const t=await launch('bad-id','Handoff required')
    assert.equal(t.runs[0].state,'Unknown')
    assert.equal(lab.events.filter(x=>x.ticket===t.id).length,1)
 })
 await test('Failed canary triggers rollback and a human recovery review',async()=>{
   const t=await launch('pass','DEV validation')
   await act(tester,t.id,'verify-dev',1);lab.mode='canary-failure'
   await act(release,t.id,'approve-prod',1,200,{artifact:t.attempts[0].digest})
   const done=await until(t.id,'Handoff required');lab.mode='pass'
   assert.deepEqual(done.runs.map(r=>r.state),['Passed','Failed','Passed'])
   assert.equal(done.runs.at(-1).stage,'Rollback')
   assert.equal(lab.deployed,source)
 })
 await test('Long-running DEV is polled once without replay and QA skips release',async()=>{
   const before=lab.calls
   const t=await launch('async','DEV validation','QA')
   assert.ok(lab.calls>before)
   assert.equal(lab.events.filter(x=>x.ticket===t.id).length,1)
   await act(tester,t.id,'verify-dev',1);assert.equal((await read(t.id)).status,'Confirm recovery')
   await act(requester,t.id,'confirm',1)
 })
 await test('PostgreSQL keeps audit evidence and the remedy lock after JVM restart',async()=>{
    const count=Number(env.persisted())
    assert.ok(count>20)
    await env.restart()
    api=await connect(env)
    assert.equal((await api.read(locked)).attempts.length,3)
    assert.ok(Number(env.persisted())>=count)
    await api.act(api.support,locked,'change',3,409)
    return count+' events persisted before restart.'
 })
 await test('Alertmanager authentication, duplicate delivery and recovery notification',async()=>{
    async function send(status,token,expected){
      const r=await fetch(env.url+'/api/inbound/network',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({status,commonLabels:{alertname:'Synthetic edge probe'},commonAnnotations:{summary:'Packet loss'}})})
      assert.equal(r.status,expected)
    }
    await send('firing','invalid',403)
    await send('firing',env.hook,202);await send('firing',env.hook,202);await send('resolved',env.hook,202)
    const tickets=(await api.view()).tickets.filter(t=>t.title==='Synthetic edge probe')
    assert.equal(tickets.length,1);assert.equal(tickets[0].notes.length,1);assert.equal(tickets[0].status,'Investigating')
 })
 await browserSuite(test,env,api)
}
