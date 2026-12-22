import {setup} from './setup.mjs'
import {connect} from './api.mjs'
import {response,digestOf} from './fixtures/gateway.mjs'
import {mkdirSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'

const live=process.argv.includes('--gemini')
const secret=live?process.env.GEMINI_API_KEY:null
delete process.env.GEMINI_API_KEY
if(live&&!secret)throw Error('Use Run-Gemini.ps1 to supply a masked credential.')
const mode=live?'gemini':'offline'
const started=new Date().toISOString()
const results=[]
mkdirSync('reports',{recursive:true})
let env,api
async function test(name,work){
  const begin=Date.now()
  try {
    const detail=await work()
    results.push({name,status:'PASS',ms:Date.now()-begin,detail:typeof detail==='string'?detail:''})
    console.log('PASS '+name)
  }catch(e){
    const at=e.stack?.split('\n').find(x=>x.includes('.mjs:'))?.trim().split(/[\\/]/).at(-1)||''
    const msg=(e.message||'').split('\n')[0].slice(0,160).replace(/(?:AQ\.|AIza|ghp_|github_pat_)[a-zA-Z0-9_.-]+/g,'[removed]')
    const detail=(e.name+' '+msg+' '+at).replaceAll(secret||'unused-secret','[removed]')
    results.push({name,status:'FAIL',detail,ms:Date.now()-begin})
    console.log('FAIL '+name+' '+detail)
    process.exitCode=1
    return false
  }
  return true
}
async function workflow(){
  const {read,act,create,until,support,requester,tester,release,admin,path}=api
  const id=await create('Checkout gateway returns 503 after readiness update')
  let t
  const advice=await test('Requester receives one actionable suggestion',async()=>{
    await act(requester,id,'suggest',0)
    t=await read(id)
    assert.equal(t.status,'Advice offered','Advice: '+t.status+' / '+t.reason)
    assert.equal(t.modelCalls,1)
    assert.match(t.attempts[0].model,/^Gemini/)
    assert.ok(t.attempts[0].action.length>10)
    assert.equal(t.attempts[0].kind,'Advice')
    await act(requester,id,'failed',1)
    return 'INC-'+id+' · '+(live?'Live Gemini via Spring AI':'Local model fixture')+' · failed advice recorded.'
  })
  if(!advice)return
  const changed=await test('Support prepares a reviewable fix from the observed configuration',async()=>{
    await act(support,id,'change',1)
    t=await read(id)
    assert.equal(t.status,'DEV review','Change: '+t.status+' / '+t.reason)
    const a=t.attempts.at(-1)
    assert.equal(t.modelCalls,2)
    assert.equal(a.kind,'Change')
    assert.match(a.model,/^Gemini/)
    assert.ok(a.diff.includes('config/gateway.properties') && a.diff.includes('+readiness=/readyz') && a.diff.includes('-readiness=/obsolete'),'Proposed patch does not match the observed file and values')
    assert.ok(a.test&&a.rollback&&a.risk)
    assert.equal(t.runs.length,0)
    return 'readiness=/obsolete to readiness=/readyz. Test, risk and rollback present.'
  })
  if(!changed)return
  await test('Access rules block requester approval and stale proposals',async()=>{
    await act(requester,id,'approve-dev',2,403)
    await act(tester,id,'approve-dev',1,409)
    assert.equal((await read(id)).runs.length,0)
  })
  if(!await test('Tester approval runs the exact diff in isolated DEV',async()=>{
    await act(tester,id,'approve-dev',2)
    t=await until(id,'DEV validation')
    assert.equal(t.attempts.at(-1).digest,digestOf('readiness=/readyz'))
    assert.equal(response(env.lab.deployed,'/checkout'),503)
    return t.runs[0].detail
  }))return
  await test('Release gate enforces manual validation, distinct role and digest',async()=>{
    await act(release,id,'approve-prod',2,409)
    await act(tester,id,'verify-dev',2,200,{note:'DEV checkout and control HTTP 200.'})
    await act(tester,id,'approve-prod',2,403)
    await act(release,id,'approve-prod',2,409,{artifact:'sha256:'+'f'.repeat(64)})
    assert.equal((await read(id)).runs.length,1)
  })
  if(!await test('Release reviewer promotes the tested artifact to loopback only',async()=>{
    const artifact=t.attempts.at(-1).digest
    await act(release,id,'approve-prod',2,200,{artifact})
    t=await until(id,'Confirm recovery')
    assert.equal(t.runs[1].artifact,artifact)
    assert.equal(response(env.lab.deployed,'/checkout'),200)
    assert.equal(response(env.lab.deployed,'/health'),200)
    return artifact
  }))return
  await test('Confirmation, independent lesson approval and reopening',async()=>{
    await act(requester,id,'confirm',2,200,{note:'Checkout recovered on the simulated target.'})
    const review={ticket:id,version:1,proof:'Verified checkout and health on release r18.',action:'publish'}
    await support(path+'/knowledge',review,403)
    await tester(path+'/knowledge',review)
    const lesson=async()=>(await api.view()).lessons.find(l=>l.ticket===id)
    assert.equal((await lesson()).status,'Published')
    await act(requester,id,'reopen',2)
    assert.equal((await lesson()).status,'Suspended')
    assert.equal((await read(id)).status,'Handoff required')
    assert.ok((await admin(path)).history.some(h=>h.ticket===id&&h.action==='approve-prod'))
    return 'Two attempts retained. Lesson withdrawn on reopening.'
  })
}
try{
 if(await test('Start isolated PostgreSQL, Spring Boot, TLS bridge and seven identities',async()=>{
   env=await setup(live,secret)
   api=await connect(env)
   const project=await api.view()
   assert.equal(project.services.length,7)
   assert.ok(project.services[0].observedAt>0,'Missing signed-in observation')
   return 'Synthetic checkout project. Seven service routes, six roles and one excluded account.'
 })){
   await workflow()
   if(!live)await (await import('./matrix.mjs')).matrix(test,env,api)
 }
}catch(e){await test('Suite execution',()=>{throw e})}
finally{
 if(env){
  if(process.exitCode)console.log('Diagnostics',env.log.slice(-10),env.lab.error||'')
  await test('Dispose of isolated database, temporary certificate and test JVM',async()=>env.cleanup())
 }
 const report={mode,started,ended:new Date().toISOString(),model:live?env?.model:'Loopback model fixture',results,
  runs:env?.lab.events||[],fixtureModelRequests:env?.lab.modelCalls.length,success:!process.exitCode}
 writeFileSync('reports/'+mode+'.json',JSON.stringify(report,null,2)+'\n')
 console.log(mode,results.length,'checks,',results.filter(r=>r.status==='FAIL').length,'failures')
}
