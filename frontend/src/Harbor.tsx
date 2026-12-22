import {useState} from 'react'
import {FlaskConical, ArrowRight, Plus} from 'lucide-react'
import type {Props,Ticket} from './types'

export const harborId='harbor-checkout'
export const harborUsers=['requester','support','tester','release','admin','auditor'].map(role=>'pilot.'+role)
const next:Record<string,[string,string]>={
 'Investigating':['requester','Suggest a solution. If it fails, choose Still affected.'],
 'Advice offered':['requester','Try the advice, then choose Still affected to request a change.'],
 'Needs investigation':['support','Review the observations and choose Prepare change.'],
 'DEV review':['tester','Inspect the patch and approve the isolated DEV test.'],
 'DEV validation':['tester','Check Runs, then record the DEV result.'],
 'Production review':['release','Verify the digest and approve the local release simulation.'],
 'Confirm recovery':['requester','Confirm recovery or report the remaining issue.'],
 'Closed':['tester','Open Knowledge base to review the draft lesson.'],
 'Handoff required':['support','Review the handoff and accept ownership.'],
 'Human investigating':['support','Record the manual resolution after verification.']
}

export function Harbor({view,session,open,post,busy,t,switchTo}:Props&{t?:Ticket;switchTo:(name:string)=>void}){
 const [scenario,setScenario]=useState('success')
 const [role,hint]=next[t?.status||'']||['','The local worker is checking this run.']
 const destination=t&&role==='requester'?t.requester:'pilot.'+role
 const canCreate=['REQUESTER','SUPPORT','ADMIN'].includes(session.role)
 const enabled=view.gemini&&view.project.modelAccess&&!view.project.paused
 async function example(){
    const result=await post('/sample',{scenario},'Checkout incident created')
    if(result)open(result.id)
 }
 return <section className="harborLab" aria-label="Harbor Checkout guide">
   <div className="harborText"><div className="harborTitle"><FlaskConical size={18}/><b>Harbor Checkout</b>
   <span>{enabled?'Gemini 3.5 Flash-Lite':'Gemini disabled'}</span><span>Local release simulator</span></div>
   <p>{t?hint:'Use synthetic data only. Gemini receives the ticket and selected evidence. Start with the 503 incident or create a fresh scenario.'}</p>
   {!t&&<details><summary>How to test the workflow</summary>
    <ol><li><b>Requester</b> — open the checkout incident, suggest a solution and choose Still affected.</li>
    <li><b>Support</b> — prepare the change. <b>Tester</b> — approve DEV, inspect Runs and verify the result.</li>
    <li><b>Release</b> — approve the simulated release. <b>Requester</b> — confirm recovery.</li>
    <li>Use each sign-in prompt to return to the same incident with a different role. No live deployment is possible.</li></ol></details>}
   </div>
   {!t&&canCreate&&<div className="harborActions"><select aria-label="Checkout scenario" value={scenario} onChange={e=>setScenario(e.target.value)}>
     <option value="success">Checkout 503</option><option value="failure">DEV failure</option><option value="rollback">Canary rollback</option>
    </select><button type="button" disabled={busy} onClick={example}><Plus size={15}/>Create scenario</button></div>}
   {t&&role&&session.username!==destination&&harborUsers.includes(destination)&&<button type="button" disabled={busy} onClick={()=>switchTo(destination)}>Sign in as {destination}<ArrowRight size={15}/></button>}
 </section>
}
