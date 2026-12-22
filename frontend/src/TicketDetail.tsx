import {useState} from 'react'
import {ArrowLeft,ArrowRight,Check,Copy,LifeBuoy,Sparkles} from 'lucide-react'
import {type Props,type Ticket,type Run,date,active} from './types'
import {Avatar,Counter,Dialog,Empty,History,Priority,Section,Status,Tabs} from './ui'

export function Runs({runs}:{runs:Run[]}){
 return runs.length?<div className="stack">{[...runs].reverse().map(r=><div className="run" key={r.id}><div className="heading"><strong>{r.stage} · Attempt {r.attempt}</strong><Status value={r.state}/></div>
 <small>{date(r.started)} · {r.actor} · {r.id}</small><p>{r.detail||'Waiting for pipeline results…'}</p>{r.artifact&&<code>{r.artifact}</code>}</div>)}</div>:<Empty>No pipeline has run yet.</Empty>
}

const labels:Record<string,string>={suggest:'Suggest solution',change:'Prepare change',failed:'Still affected',claim:'Assign to me',escalate:'Ask for human help',accept:'Accept handoff','human-fix':'Record human fix',confirm:'Confirm resolution',reopen:'Reopen ticket','approve-dev':'Approve DEV test','verify-dev':'Verify DEV result','approve-prod':'Approve production',rollback:'Restore previous release',reject:'Reject change',link:'Link duplicate'}
const required=['failed','human-fix','verify-dev','reject','reopen','link']
const hints:Record<string,string>={failed:'What did you observe after trying the proposed solution?',reject:'Explain why this change should not proceed. This attempt remains counted.',reopen:'What returned? Any related lesson will be suspended.',escalate:'Describe the help you need. This will stop AI remedies and prepare the initial findings.',confirm:'Confirm that the original problem is resolved. This creates a draft lesson for independent review.','human-fix':'Describe the confirmed cause, repair, and verification for the requester.','verify-dev':'Record the manual reproduction and result in DEV. Confirm that the original issue is resolved there.','approve-prod':'Approve only the tested artifact below. A failed rollout requests the approved rollback.','approve-dev':'Authorise the reviewed candidate and its test plan in DEV only.',rollback:'Request recovery for this exact release and transfer follow-up to human support.',link:'Select an existing ticket for the same service and environment.'}

export function TicketDetail({view,session,post,open,go,busy,t}:Props&{t:Ticket}){
 const [tab,setTab]=useState(t.status==='Handoff required'?'Handoff':t.attempts.length?'Solution':'Details')
 const [dialog,setDialog]=useState<{key:string;count:number;artifact:string}|null>(null)
 const [comment,setComment]=useState(''),[copied,setCopied]=useState('')
 const p=view.project, a=t.attempts.at(-1), role=session.role, support=['SUPPORT','ADMIN'].includes(role), owner=t.requester===session.username
 const available=role!=='AUDITOR', investigate=['Investigating','Needs investigation'].includes(t.status)
 const canAct=available&&!t.parent
 const actions:string[]=[]
 if(canAct){
   if(investigate&&!p.paused){
     if(!t.attempts.some(x=>x.kind==='Advice'))actions.push('suggest')
     if(support)actions.push('change')
   }
   if(support&&investigate&&t.owner!==session.username)actions.push('claim')
   if(support&&!a&&investigate&&p.tickets.some(x=>x.id!==t.id&&x.service===t.service&&x.environment===t.environment&&active(x)))actions.push('link')
   if(['Advice offered','Confirm recovery'].includes(t.status)&&(owner||support))actions.push('confirm','failed')
   if(t.status==='DEV review'&&role==='TESTER')actions.push('approve-dev','reject')
   if(t.status==='DEV validation'&&role==='TESTER')actions.push('verify-dev','failed')
   if(t.status==='Production review'&&role==='RELEASE')actions.push('approve-prod','reject')
   if(role==='RELEASE'&&t.runs.at(-1)?.stage==='Production'&&t.runs.at(-1)?.state==='Passed'&&['Confirm recovery','Handoff required','Human investigating'].includes(t.status))actions.push('rollback')
   if(t.status==='Handoff required'&&support)actions.push('accept')
   if(t.status==='Human investigating'&&t.owner===session.username)actions.push('human-fix')
   if(t.status==='Closed'&&(owner||support))actions.push('reopen')
 }
 const route='/tickets/'+t.id
 const openAction=(key:string)=>setDialog({key,count:t.attempts.length,artifact:a?.digest||''})
 const yes=async(key:string,note='',parent=0)=>{
   const result=await post(route,{action:key,note,attempt:dialog?.count??t.attempts.length,artifact:dialog?.artifact??a?.digest??'',parent},key==='note'?'Comment added':'Ticket updated')
   if(!result)return
   setDialog(null);setComment('')
   if(['escalate','reopen','accept'].includes(key)||(key==='failed'||key==='reject')&&t.attempts.length===3)setTab('Handoff')
   else if(['suggest','change','failed','reject'].includes(key))setTab('Solution')
   else if(key.includes('approve')||key==='rollback')setTab('Runs')
   else if(key!=='note')setTab('Details')
 }
 const guidance:Record<string,string>={
   'Investigating':'Inspect the reported facts and choose a safe next step.',
   'Needs investigation':'Use the last result to prepare a different change, or request human help.',
   'DEV review':'A DEV tester must review the proposed change before testing.',
   'DEV validation':'A tester must confirm the original user journey in DEV.',
   'Production review':'A separate release approver must check the tested artifact and recovery plan.',
   'Confirm recovery':'Confirm the original user journey works again.',
   'Handoff required':'AI fixes stopped. Review the contact and initial findings.',
   'Human investigating':'The receiving engineer owns the investigation.',
   'Closed':'Resolution confirmed. Reopening suspends related lessons.',
   'DEV testing':'The development test job is being processed.',
   'Rolling back':'Recovery is in progress. Human follow-up is required.',
   'Deploying':'Waiting for release verification and health checks.',
   'Advice offered':'Try the suggested step, then report the result.'
 }
 const tabs=['Details','Investigation','Solution','Runs','Discussion',...(t.handoff?['Handoff']:[]),...(role!=='REQUESTER'?['History']:[])]
 return <><button className="back link" onClick={()=>go('Tickets')}><ArrowLeft/>Tickets</button>
 <div className="ticketHeading"><small>INC-{t.id} &nbsp; / &nbsp; {t.service}</small><h1>{t.title}</h1><div className="actions"><Status value={t.status}/><Priority value={t.priority}/><span>{t.environment}</span><Counter value={t.attempts.length}/></div></div>
 <div className="detailGrid"><div className="stack">
 <div className="panel noPad"><Tabs items={tabs} active={tab} set={setTab}/><div className="content">
 {tab==='Details'&&<><h3>Issue description</h3><p className="pre">{t.description}</p>
 {t.resolution&&<div className="notice good"><strong>Recorded solution</strong><p>{t.resolution}</p></div>}
 {t.parent&&<p>Linked to INC-{t.parent}. {p.tickets.some(x=>x.id===t.parent)&&<button className="link" onClick={()=>open(t.parent!)}>Open parent</button>}</p>}
 <h3>Activity</h3>{t.notes.length?<History items={t.notes.map((n,i)=>({id:i,actor:n.actor,action:'Observation',detail:n.text,at:n.at,ticket:0})).reverse()}/>:<p className="subtle">No additional observations yet.</p>}</>}
 {tab==='Investigation'&&<><h3>Initial assessment</h3><p>{t.summary}</p><h3>Working hypothesis</h3><p>{t.hypothesis}</p><h3>Evidence</h3><p className="pre">{t.evidence}</p><small>Hypotheses need verification. Missing telemetry is never treated as evidence of health.</small></>}
 {tab==='Solution'&&(a?[...t.attempts].reverse().map(x=><div className="solution" key={x.number}>
 <div className="heading"><strong>{x.kind} · Attempt {x.number} of 3</strong><Status value={x.outcome==='Pending'?'Pending':x.outcome==='Confirmed'?'Confirmed':'Recorded'}/></div>
 <small>{x.model} · {x.author} · {date(x.createdAt)}</small><p className="pre">{x.action}</p>
 {x.diff&&<pre>{x.diff}</pre>}{x.test&&<><h4>Success criteria</h4><p>{x.test}</p></>}
 {x.kind==='Change'&&<><h4>Impact and rollback</h4><p>{x.risk} {x.rollback}</p><small>DEV approval · {x.devApprover||'Pending'} &nbsp; Production · {x.prodApprover||'Pending'}</small>{x.digest&&<code>{x.digest}</code>}</>}
 {x.outcome!=='Pending'&&<p className="notice">{x.outcome}</p>}</div>):<Empty>No solutions proposed. Review the investigation first.</Empty>)}
 {tab==='Runs'&&<Runs runs={t.runs}/>}
 {tab==='Discussion'&&<><History items={t.notes.map((n,i)=>({id:i,actor:n.actor,action:'Comment',detail:n.text,at:n.at,ticket:0}))}/>
 {canAct&&active(t)&&<form onSubmit={e=>{e.preventDefault();yes('note',comment)}}><label>Comment<textarea rows={3} maxLength={1800} required value={comment} onChange={e=>setComment(e.target.value)} placeholder="Add a sanitised observation…"/></label><button className="primary" disabled={busy}>Post comment</button></form>}</>}
 {tab==='Handoff'&&<><h3>{t.contact}</h3><p>Backup · {t.backup}</p><div className="notice warn">{t.acceptedAt?'Accepted '+date(t.acceptedAt):'Acknowledgement due '+date(t.ackDue)}</div>
 <pre className="brief">{t.handoff}</pre><button onClick={async()=>{try{await navigator.clipboard.writeText(t.handoff);setCopied('Copied')}catch{setCopied('Select the brief above to copy it.')}}}><Copy/>Copy findings</button> {copied}<small>Check for sensitive details before sharing. No message is sent.</small></>}
 {tab==='History'&&<History items={view.history.filter(h=>h.ticket===t.id)}/>}
 </div></div></div>
 <aside className="stack"><Section name="Next step"><p>{guidance[t.status]||t.status}</p>
 {t.status==='Handoff required'&&tab!=='Handoff'&&<button className="link" onClick={()=>setTab('Handoff')}>View findings <ArrowRight/></button>}
 <div className="vertical">{actions.map((key,i)=><button key={key} disabled={busy||p.paused&&['approve-dev','approve-prod','rollback'].includes(key)} className={i===0?'primary':''} onClick={()=>['suggest','change','claim','accept'].includes(key)?yes(key):openAction(key)}>
 {key==='suggest'||key==='change'?<Sparkles/>:i===0?<Check/>:null}{labels[key]}</button>)}
 {canAct&&active(t)&&!['Handoff required','Human investigating','Rolling back','DEV testing','Deploying'].includes(t.status)&&<button onClick={()=>openAction('escalate')}><LifeBuoy/>Ask for human help</button>}</div>
 {view.demo&&<small>Use the account menu to switch demo roles.</small>}</Section>
 <Section name="Ticket information"><dl>{Object.entries({'Assigned to':t.owner,Requester:t.requester,Category:t.category,Release:t.release||'Unknown',Created:date(t.createdAt),'Resolve by':date(t.dueAt),'Gemini calls':t.modelCalls+' / '+p.modelLimit}).map(([k,v])=><div key={k}><dt>{k}</dt><dd>{k==='Assigned to'&&<Avatar name={v}/>}{v}</dd></div>)}</dl></Section></aside></div>
 {dialog&&<Dialog title={labels[dialog.key]} close={()=>setDialog(null)}><form onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);yes(dialog.key,String(f.get('note')||''),Number(f.get('parent')||0))}}>
 <p>{hints[dialog.key]}</p>{(dialog.key.startsWith('approve')||dialog.key==='rollback')&&a&&<>
 <div className="notice warn">{view.harbor?'Harbor simulation only · No live deployment':view.demo?'Simulation only':t.service+' / '+t.environment} · Attempt {a.number}</div><strong>{a.action}</strong><pre>{a.diff}</pre><p>{a.test}</p><p>{a.risk} {a.rollback}</p>{a.digest&&<code>{a.digest}</code>}</>}
 {dialog.key==='link'?<label>Parent ticket<select name="parent" required>{p.tickets.filter(x=>x.id!==t.id&&x.service===t.service&&x.environment===t.environment&&active(x)).map(x=><option key={x.id} value={x.id}>INC-{x.id} {x.title}</option>)}</select></label>:
 <label>Review notes {required.includes(dialog.key)?'':'(optional)'}<textarea maxLength={700} required={required.includes(dialog.key)} name="note" rows={4}/></label>}
 <div className="actions end"><button type="button" onClick={()=>setDialog(null)}>Cancel</button><button className="primary" disabled={busy}>{labels[dialog.key]}</button></div></form></Dialog>}
 </>
}
