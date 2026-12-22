import assert from 'node:assert/strict'
import {setTimeout as pause} from 'node:timers/promises'
import {description} from './fixtures/gateway.mjs'
import {roles} from './setup.mjs'

export const members=roles.filter(r=>r!=='stranger').map(r=>'qa.'+r)
export async function session(env,role){
  let cookie='',csrf=''
  async function api(path,body,expected=200,skipCsrf=false){
    const opts={headers:{Cookie:cookie,'X-CSRF-TOKEN':skipCsrf?'':csrf},redirect:'manual',signal:AbortSignal.timeout(55000)}
    if(body!==undefined){
      const form=body instanceof URLSearchParams
      opts.method='POST'
      opts.headers['Content-Type']=form?'application/x-www-form-urlencoded':'application/json'
      opts.body=form?String(body):JSON.stringify(body)
    }
    const r=await fetch(env.url+'/api/'+path,opts)
    for(const header of r.headers.getSetCookie())if(header.startsWith('JSESSIONID='))cookie=header.split(';')[0]
    assert.equal(r.status,expected,role+' '+path+' expected '+expected+' received '+r.status)
    const data=await r.text()
    return data?JSON.parse(data):null
  }
  const before=await api('session')
  assert.equal(before.demo,false)
  csrf=before.csrf
  await api('login',new URLSearchParams({username:'qa.'+role,password:env.secrets[role]}),204)
  const current=await api('session')
  assert.equal(current.username,'qa.'+role)
  csrf=current.csrf
  return api
}
export async function connect(env){
  const people=Object.fromEntries(await Promise.all(roles.map(async r=>[r,await session(env,r)])))
  const {admin,requester,support}=people
  const first=!env.lab.project
  if(first)env.lab.project=(await admin('projects',{name:'Harbor checkout · integration testing'})).id
  const path='projects/'+env.lab.project
  const settings=(options={})=>admin(path+'/settings',{modelLimit:3,paused:false,modelAccess:true,members,...options})
  const sync=()=>admin(path+'/sync',{service:'Checkout gateway'})
  const view=async(who=support)=>(await who(path)).project
  const read=async(id,who=support)=>(await view(who)).tickets.find(t=>t.id===id)
  const create=async(title,options={},who=requester)=>(await who(path+'/tickets',{title,service:'Checkout gateway',environment:'Production',priority:'P2',description,...options})).id
  const act=(who,id,action,attempt,expected=200,opts={})=>who(path+'/tickets/'+id,{action,attempt,artifact:'',note:'Independent test evidence. Synthetic checkout still affected.',parent:0,...opts},expected)
  const until=async(id,status)=>{
    for(let i=0;i<100;i++){
      const t=await read(id)
      if(t.status===status)return t
      if(t.status==='Handoff required'||(t.status==='Needs investigation'&&status==='DEV validation'))break
      await pause(430)
    }
    throw Error('Expected '+status+' but received '+(await read(id)).status+' '+(env.lab.error||''))
  }
  if(first){
    await settings()
    for(const [name,category,provider] of [
     ['Checkout gateway','Production support','Application'],['Edge network','Public cloud','Azure'],['Build runner','DevOps','Jenkins'],
     ['Compute pool','Private cloud','OpenStack'],['Storefront','Development','Application'],
     ['Incident response','Production support','Local'],['Security response','Production support','Local']
    ])await admin(path+'/services',{name,category,provider,repo:'',branch:'main',release:'r18',ackMinutes:15,team:name+' team',channel:'Simulated desk',backup:'Operations duty',backupChannel:'Backup queue',verified:true})
    await sync()
  }
  return {path,settings,sync,view,read,create,act,until,...people}
}
