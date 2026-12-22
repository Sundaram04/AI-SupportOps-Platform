import {useState,type FormEvent} from 'react'
import {Plus,ArrowUpRight,Server,ShieldCheck,GitBranch,RotateCw} from 'lucide-react'
import {domains,date,type Props,type Service,type Lesson,active,review} from './types'
import {Dialog,Section,Options,Status,Empty,History} from './ui'
import {CompactList,Metrics} from './Tickets'
import {Runs} from './TicketDetail'

function ServiceEditor({item,close,post,busy}:Props&{item:Partial<Service>;close:()=>void}){
 async function save(e:FormEvent<HTMLFormElement>){
  e.preventDefault()
  const f=new FormData(e.currentTarget)
  if(await post('/services',{...Object.fromEntries(f),verified:f.has('verified'),ackMinutes:Number(f.get('ackMinutes'))},'Service saved'))close()
 }
 return <Dialog title={item.name?'Edit service':'Add service'} close={close} large><form onSubmit={save}>
 <div className="split"><label>Service name<input name="name" required readOnly={!!item.name} defaultValue={item.name} placeholder="Reporting API"/></label>
 <label>Domain<select name="category" defaultValue={item.category}><Options items={domains}/></select></label></div>
 <div className="split"><label>Provider<select name="provider" defaultValue={item.provider}><Options items={['Local','Application','AWS','Azure','GCP','VMware','OpenStack','Kubernetes','GitHub Actions','Azure Pipelines','Jenkins']}/></select></label>
 <label>Deployed release<input name="release" defaultValue={item.release} placeholder="Verified build or revision"/></label></div>
 <div className="split"><label>GitHub repository<input name="repo" defaultValue={item.repo} placeholder="owner/repository (optional)"/></label>
 <label>Branch<input name="branch" required defaultValue={item.branch||'main'}/></label></div>
 <small>Only repositories explicitly allowed on the server can be indexed.</small>
 <h3>Human escalation</h3>
 <div className="split">{([['team','Primary person or group'],['channel','Approved business channel'],['backup','Backup group'],['backupChannel','Backup channel']] as const).map(([k,label])=><label key={k}>{label}<input name={k} required defaultValue={item[k]}/></label>)}</div>
 <label>Acknowledgement window in minutes<input name="ackMinutes" type="number" min="1" max="1440" required defaultValue={item.ackMinutes||30}/></label>
 <label className="check"><input name="verified" type="checkbox" defaultChecked={item.verified}/>I verified both contact routes</label>
 <div className="actions end"><button type="button" onClick={close}>Cancel</button><button disabled={busy} className="primary">Save service</button></div></form></Dialog>
}
function Settings(props:Props){
 const {view,session,post,busy}=props, p=view.project, admin=session.role==='ADMIN'
 const [editing,setEditing]=useState<Partial<Service>>()
 async function save(e:FormEvent<HTMLFormElement>){
   e.preventDefault()
   const f=new FormData(e.currentTarget)
   await post('/settings',{paused:f.has('paused'),modelAccess:f.has('modelAccess'),modelLimit:Number(f.get('modelLimit')),members:f.getAll('members')},'Project settings saved')
 }
 return <div className="stack">
 <div className="panel"><div className="heading"><h3>Service directory</h3>{admin&&<button onClick={()=>setEditing({})}><Plus/>Add service</button>}</div>
 {p.services.length?p.services.map(s=><div key={s.name} className="compact"><Server/><span><strong>{s.name}</strong><small>{s.category} · {s.provider}</small></span>
 <span>{s.team}<small>{s.verified?'Route verified':'Needs verification'}</small></span>{admin&&<button onClick={()=>setEditing(s)}>Edit</button>}</div>):<Empty>No services configured.</Empty>}</div>
 {admin?<form onSubmit={save} className="panel" key={p.id+String(p.paused)}><h3>Automation controls</h3>
 <label className="check"><input type="checkbox" name="paused" defaultChecked={p.paused}/>Pause indexing, new proposals and job dispatch</label>
 <small>Already running jobs need separate reconciliation with their operator.</small>
 <label className="check"><input type="checkbox" name="modelAccess" disabled={!view.gemini} defaultChecked={p.modelAccess}/>Allow Gemini to process selected project evidence</label>
 <small>{view.gemini?'Review data boundaries and permission before enabling.':'Gemini is disabled on this server. Local playbooks are available.'}</small>
 <label>Model call budget per ticket<input name="modelLimit" type="number" defaultValue={p.modelLimit} min={1} max={100}/></label>
 <h3>Project members</h3><div className="split">{Object.entries(session.accounts).map(([user,role])=><label key={user} className="check"><input type="checkbox" name="members" value={user} defaultChecked={role==='ADMIN'||p.members.includes(user)} disabled={role==='ADMIN'}/>{user} · {role}</label>)}</div>
 <div className="actions"><button className="primary" disabled={busy}>Save settings</button></div></form>:<div className="notice">Administrators manage access, routing and integrations.</div>}
 {editing&&<ServiceEditor {...props} item={editing} close={()=>setEditing(undefined)}/>}</div>
}
function Library(props:Props){
 const {view,session,open,post,busy}=props
 const [lesson,select]=useState<Lesson>()
 const canReview=['ADMIN','SUPPORT','TESTER'].includes(session.role)
 return <div className="stack">{!view.project.lessons.length&&<Empty>Confirm a resolution to create the first draft lesson.</Empty>}
 {view.project.lessons.map(l=><div key={l.ticket+'-'+l.version} className="panel">
 <div className="heading"><button className="link" onClick={()=>open(l.ticket)}>INC-{l.ticket} <ArrowUpRight/></button><Status value={l.status==='Published'&&l.expires<Date.now()?'Expired':l.status}/></div>
 <h3>{l.title}</h3><small>{l.service} · {l.release||'Unknown release'} · Revision {l.version} · Author {l.owner}</small>
 <p>{l.fix}</p>{l.proof&&<p>Verification by {l.reviewer} · {l.proof} · Expires {date(l.expires)}</p>}
 {canReview&&l.status!=='Suspended'&&<div className="actions">{l.status==='Draft'&&l.owner!==session.username&&<button className="primary" onClick={()=>select(l)}>Review lesson</button>}
 <button disabled={busy} onClick={()=>post('/knowledge',{ticket:l.ticket,version:l.version,action:'withdraw',proof:''},'Lesson suspended')}>Suspend</button></div>}</div>)}
 {lesson&&<Dialog title="Publish reviewed lesson" close={()=>select(undefined)}><form onSubmit={async e=>{e.preventDefault();if(await post('/knowledge',{ticket:lesson.ticket,version:lesson.version,action:'publish',proof:new FormData(e.currentTarget).get('proof')},'Lesson published'))select(undefined)}}>
 <p>{lesson.fix}</p><label>Evidence of successful independent verification<textarea required rows={4} maxLength={1000} name="proof"/></label><p>Only compatible incidents for {lesson.service} on release {lesson.release} may retrieve this lesson.</p>
 <button className="primary" disabled={busy}>Publish for 90 days</button></form></Dialog>}</div>
}

export function ProjectPage(props:Props&{page:string;filter:(name:string)=>void}){
 const {view,session,page,go,open,post,filter,busy}=props,p=view.project,items=p.tickets
 const jobs=items.flatMap(t=>t.runs.map(r=>({r,t}))).sort((a,b)=>b.r.started-a.r.started)
 const intro:Record<string,string>={Overview:'Current workload, priorities and service health.',Agents:'Investigation progress and automation limits.',Approvals:'Development, manual validation and production decisions.',Repositories:'Read-only GitHub coverage and indexed revisions.',Environments:'Service providers, release evidence and observed health.',Pipelines:'Test runs, releases and recovery jobs.',Knowledge:'Review confirmed remedies before agents reuse them.',Analytics:'Resolution and escalation measures for this project.',Audit:'The most recent 500 recorded events for this project.',Settings:'Manage services, contact routes, membership and data access.'}
 const closed=items.filter(t=>t.status==='Closed')
 const acknowledged=items.filter(t=>t.acceptedAt)
 return <><div className="heading"><div><h1>{page==='Audit'?'Audit log':page==='Settings'?'Project settings':page==='Knowledge'?'Knowledge base':page}</h1><p className="subtle">{intro[page]}</p></div></div>
 {['Overview','Analytics'].includes(page)&&<Metrics tickets={items} filter={filter}/>}
 {page==='Overview'&&<div className="detailGrid"><Section name="Priority queue"><CompactList items={items.filter(active).sort((a,b)=>a.priority.localeCompare(b.priority)).slice(0,8)} open={open}/></Section><Section name="Service activity">{p.services.map(s=><div className="compact" key={s.name}><span>{s.name}<small>{s.provider}</small></span><strong>{items.filter(t=>active(t)&&t.service===s.name).length} open</strong></div>)}<button className="link" onClick={()=>go('Environments')}>Environment details <ArrowUpRight/></button></Section></div>}
 {page==='Agents'&&<div className="stack"><div className="notice">{p.paused?'Automation paused':p.modelAccess?'Gemini enabled':'Local playbooks enabled'} · Maximum three distinct solutions per incident · {items.reduce((n,t)=>n+t.modelCalls,0)} model calls</div>
 <Section name="Current investigations"><CompactList items={items.filter(active)} open={open}/></Section></div>}
 {page==='Approvals'&&<div className="stack">{['DEV review','DEV validation','Production review'].map(s=><Section key={s} name={s}><CompactList items={items.filter(t=>t.status===s)} open={open}/></Section>)}</div>}
 {page==='Settings'&&<Settings {...props}/>}
 {page==='Knowledge'&&<Library {...props}/>}
 {page==='Audit'&&<Section name="Project history"><History items={view.history}/></Section>}
 {page==='Analytics'&&<div className="cards">
 <Section name="Ticket outcomes">{Object.entries({'Total tickets':items.length,'Closed tickets':closed.length,'First-attempt resolutions':closed.filter(t=>t.attempts.length===1&&!t.reason).length,'Escalations':items.filter(t=>t.handoff).length,'Human acknowledgements':acknowledged.length,'Overdue unresolved':items.filter(t=>active(t)&&t.dueAt<Date.now()).length,'Mean recovery time':closed.length?Math.round(closed.reduce((n,t)=>n+t.closedAt-t.createdAt,0)/closed.length/60000)+' min':'—','Failed jobs':jobs.filter(({r})=>r.state==='Failed').length}).map(([label,v])=><div key={label} className="compact"><span>{label}</span><b>{v}</b></div>)}</Section>
 <Section name="Issues by domain">{domains.map(d=>{const count=items.filter(t=>t.category===d).length;return <div className="bar" key={d}><span>{d}<b>{count}</b></span><progress value={count} max={Math.max(1,items.length)}/></div>})}</Section></div>}
 {page==='Pipelines'&&<div className="stack">{(view.demo||view.harbor)&&<div className="notice">DEV tests run against local fixtures. Production and rollback are simulated.</div>}{jobs.length?jobs.map(({r,t})=><div key={r.id} className="panel"><button className="link" onClick={()=>open(t.id)}>INC-{t.id} · {t.title}</button><Runs runs={[r]}/></div>):<Empty>Approved changes will appear here.</Empty>}</div>}
 {['Repositories','Environments'].includes(page)&&<><div className="notice">{view.harbor?'Harbor uses a local checkout fixture. Live deployments and external monitoring are disabled.':view.demo?'Simulation workspace. External infrastructure is disabled.':view.bridge?'Operations bridge configured. Check observation times before approval.':'Operations bridge not configured.'} {session.role==='ADMIN'&&<button className="link" onClick={()=>go('Settings')}>Configure services</button>}</div>
 <div className="cards">{p.services.map(s=><div className="panel" key={s.name}><div className="heading"><h3>{s.name}</h3>{page==='Repositories'?<GitBranch/>:<Server/>}</div>
 {page==='Repositories'?<><strong>{s.repo||'No repository attached'}</strong><p>{s.syncStatus} · {s.indexed} files</p><small>Branch {s.branch} · Last scan {date(s.syncedAt)}</small>{s.revision&&<code>{s.revision}</code>}</>:<><strong>{s.provider} · {s.release||'Release unknown'}</strong>{s.alert&&<p>Last alert · {date(s.alertAt)} · {s.alert}</p>}<p>{s.signal||'No monitoring data connected.'}</p><small>Last observation {date(s.observedAt)}</small><p>{s.verified&&<ShieldCheck size={16}/>} {s.team}</p></>}
 {!view.demo&&!view.harbor&&session.role==='ADMIN'&&<button disabled={busy||p.paused} onClick={()=>post('/sync',{service:s.name},'Sync finished. Check coverage and status.')}><RotateCw/>Sync now</button>}</div>)}</div></>}
 </>
}
