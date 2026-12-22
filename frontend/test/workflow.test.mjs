import test from 'node:test'
import assert from 'node:assert/strict'
import {setTimeout as wait} from 'node:timers/promises'

const base='http://127.0.0.1:'+(process.env.SUPPORT_TEST_PORT||'8092')+'/api/'
async function person(name){
  let cookie='',csrf=''
  async function call(path,body,expected=200){
    const options={headers:{Cookie:cookie,'X-CSRF-TOKEN':csrf},redirect:'manual'}
    if(body){
      const form=body instanceof URLSearchParams
      options.method='POST'
      options.headers['Content-Type']=form?'application/x-www-form-urlencoded':'application/json'
      options.body=form?String(body):JSON.stringify(body)
    }
    const response=await fetch(base+path,options)
    for(const h of response.headers.getSetCookie())if(h.startsWith('JSESSIONID='))cookie=h.split(';')[0]
    const data=await response.text()
    assert.equal(response.status,expected,name+' '+path+' '+data.slice(0,150))
    return data?JSON.parse(data):undefined
  }
  const info=await call('session')
  assert.ok(info.demo,'This suite only operates on an explicitly enabled local demo.')
  csrf=info.csrf
  await call('login',new URLSearchParams({username:name,password:'local-demo'}),204)
  const session=await call('session')
  csrf=session.csrf
  assert.equal(session.username,name)
  return call
}

test('A demo requester, support engineer, DEV tester and release approver resolve a production ticket',async()=>{
 const user=await person('requester'),support=await person('support'),tester=await person('tester'),release=await person('release')
 const project='projects/sandbox'
 const {id}=await user(project+'/tickets',{title:'503 in report export',description:'The gateway fails for PDF reports.',environment:'Production',service:'Reporting API',priority:'P2'})
 const ticket=async()=> (await support(project)).project.tickets.find(t=>t.id===id)
 const doAs=(who,action,attempt,expected=200,artifact='')=>who(project+'/tickets/'+id,{action,note:'Recorded synthetic reproduction',attempt,artifact,parent:0},expected)
 async function until(status){
    for(let i=0;i<30;i++){const t=await ticket();if(t.status===status)return t;await wait(500)}
    assert.fail('Timed out waiting for '+status+'; observed '+(await ticket()).status)
 }
 await doAs(user,'suggest',0)
 await doAs(user,'failed',1)
 await doAs(support,'change',1)
 await doAs(user,'approve-dev',2,403)
 await doAs(tester,'approve-dev',2)
 const result=await until('DEV validation')
 const digest=result.attempts.at(-1).digest
 assert.match(digest,/^sha256:[0-9a-f]{64}$/)
 assert.match(result.runs.at(-1).detail,/control checks passed/)
 await doAs(tester,'verify-dev',2)
 await doAs(release,'approve-prod',2,409,'stale')
 await doAs(release,'approve-prod',2,200,digest)
 const finished=await until('Confirm recovery')
 assert.equal(finished.runs.at(-1).artifact,digest)
 await doAs(user,'confirm',2)
 await until('Closed')
 await tester(project+'/knowledge',{ticket:id,version:1,action:'publish',proof:'Independent reproduction passed.'})
 assert.ok((await support(project)).project.lessons.some(l=>l.ticket===id&&l.status==='Published'))
 await doAs(user,'reopen',2)
 assert.equal((await ticket()).status,'Handoff required')
 assert.ok((await support(project)).project.lessons.some(l=>l.ticket===id&&l.status==='Suspended'))
})

test('Three unsuccessful remedies end in a human handoff and never a fourth remedy',async()=>{
 const requester=await person('requester'),support=await person('support'),tester=await person('tester')
 const project='projects/sandbox'
 const {id}=await requester(project+'/tickets',{title:'Pipeline failed again',description:'CI fails when restoring the build cache.',environment:'DEV',service:'Build pipeline',priority:'P3'})
 const act=(who,action,attempt,code=200)=>who(project+'/tickets/'+id,{action,attempt,note:'Synthetic feedback',artifact:'',parent:0},code)
 await act(requester,'suggest',0)
 await act(requester,'failed',1)
 for(let attempt=1;attempt<=2;attempt++){await act(support,'change',attempt);await act(tester,'reject',attempt+1)}
 await act(support,'change',3,409)
 const result=(await requester(project)).project.tickets.find(t=>t.id===id)
 assert.equal(result.status,'Handoff required')
 assert.match(result.handoff,/DevOps Engineering/)
 assert.match(result.handoff,/#3/)
 await act(support,'accept',3)
 await act(support,'human-fix',3)
 await act(requester,'confirm',3)
 assert.equal((await requester(project)).project.tickets.find(t=>t.id===id).status,'Closed')
})

test('Access boundaries protect ticket evidence, settings and unrelated workspaces',async()=>{
 const requester=await person('requester'),ops=await person('support'),viewer=await person('auditor')
 const project='projects/sandbox'
 const ticket={title:'Retry loop',description:'An example UI defect',environment:'QA',service:'Customer portal',priority:'P4'}
 const {id}=await ops(project+'/tickets',ticket)
 const limited=await requester(project)
 assert.ok(!limited.project.tickets.some(t=>t.id===id))
 assert.deepEqual(limited.history,[])
 await requester(project+'/tickets/'+id,{action:'note',note:'Unrelated user',attempt:0,artifact:'',parent:0},403)
 await viewer(project+'/tickets',ticket,403)
 await ops('projects',{name:'Forbidden'},403)
 const response=await fetch(base+project+'/tickets',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(ticket)})
 assert.ok([401,403].includes(response.status))
 const denied=await fetch(base+'inbound/unregistered',{method:'POST',body:'{}'})
 assert.equal(denied.status,403)
})
