import {useState,type FormEvent} from 'react'
import {CircleDot,Clock3,Plus,Search,Columns3,List,SlidersHorizontal,RefreshCw,Inbox,GitPullRequest,Users,ArrowDown,ChevronRight} from 'lucide-react'
import {type Props,type Ticket,active,review,group,priorities,environments,relative,date} from './types'
import {Avatar,Counter,Dialog,Empty,Options,Priority,Status,Tabs} from './ui'

export function NewTicket({view,post,open,close,busy,go}:Props&{close:()=>void}){
 const services=view.project.services
 async function submit(e:FormEvent<HTMLFormElement>){
   e.preventDefault()
   const data=Object.fromEntries(new FormData(e.currentTarget))
   const response=await post('/tickets',data,'Ticket created')
   if(response){close();open(response.id)}
 }
 return <Dialog title="New ticket" close={close}>{!services.length?<div className="stack"><p>Configure a service and its escalation route before opening tickets.</p><button className="primary" onClick={()=>{close();go('Settings')}}>Project settings</button></div>:
 <form onSubmit={submit}>
 <label>Title<input required name="title" maxLength={150} autoFocus placeholder="What went wrong?"/></label>
 <label>Service<select name="service" required><Options items={services.map(s=>s.name)}/></select></label>
 <div className="split"><label>Environment<select name="environment" defaultValue="Production"><Options items={environments}/></select></label>
 <label>Priority<select name="priority" defaultValue="P3">{['P1 · Critical','P2 · High','P3 · Medium','P4 · Low'].map(s=><option key={s} value={s.slice(0,2)}>{s}</option>)}</select></label></div>
 <label>What happened?<textarea required name="description" maxLength={3000} rows={6} placeholder="Impact, first occurrence, steps to reproduce and expected result…"/></label>
 <small>Exclude secrets and personal data. Critical incidents go directly to human support.</small>
 <div className="actions end"><button type="button" onClick={close}>Cancel</button><button className="primary" disabled={busy}>Create ticket</button></div>
 </form>}</Dialog>
}
export function Metrics({tickets,filter}:{tickets:Ticket[];filter:(name:string)=>void}){
 const stats=[
   {title:'Open tickets',icon:Inbox,key:'Open',match:active,color:'blue'},
   {title:'High priority',icon:CircleDot,key:'Urgent',match:(t:Ticket)=>active(t)&&['P1','P2'].includes(t.priority),color:'red'},
   {title:'Awaiting review',icon:GitPullRequest,key:'Reviews',match:review,color:'amber'},
   {title:'Human support',icon:Users,key:'Human',match:(t:Ticket)=>group(t)==='Human support',color:'purple'}
 ]
 return <div className="metrics">{stats.map(s=><button key={s.key} onClick={()=>filter(s.key)}><span className={'metricIcon '+s.color}><s.icon size={20}/></span><span>{s.title}<strong>{tickets.filter(s.match).length}</strong></span></button>)}</div>
}
export function TicketTable({items,open}:{items:Ticket[];open:(id:number)=>void}){
 return !items.length?<Empty>No tickets match this view.</Empty>:<div className="scroll"><table className="queue"><thead><tr><th>ID</th><th>Title</th><th>State</th><th>Priority</th><th>Environment</th><th>Assigned to</th><th>Attempts</th><th>Updated <ArrowDown size={13}/></th></tr></thead>
 <tbody>{items.map(t=><tr key={t.id} onClick={()=>open(t.id)}><td><button className="link">INC-{t.id}</button></td><td><div className="titleCell"><button className="link narrowId">INC-{t.id}</button><strong>{t.title}</strong><small>{t.service}</small></div></td>
 <td><Status value={t.status}/></td><td><Priority value={t.priority}/></td>
 <td>{t.environment}</td><td><div className="assignee"><Avatar name={t.owner}/><span>{t.owner}</span></div></td>
 <td><Counter value={t.attempts.length}/></td><td title={date(t.updatedAt)}>{relative(t.updatedAt)}</td></tr>)}</tbody></table></div>
}
export function Board({items,open}:{items:Ticket[];open:(id:number)=>void}){
 return <div className="board">{['New','In progress','Review','Human support','Done'].map(col=>{
 const rows=items.filter(t=>group(t)===col)
 return <div key={col}><h4>{col} <span>{rows.length}</span></h4>{rows.map(t=><button key={t.id} onClick={()=>open(t.id)}><div><small>INC-{t.id}</small><Priority value={t.priority}/></div><strong>{t.title}</strong><small>{t.service}</small><div><Avatar name={t.owner}/><Counter value={t.attempts.length}/></div></button>)}</div>})}</div>
}
export function Tickets(props:Props&{initial:string;create:()=>void;refresh:()=>void}){
 const {view,session,open,create,refresh,initial}=props
 const [tab,setTab]=useState('All tickets'),[layout,setLayout]=useState('list'),[query,setQuery]=useState(''),[filters,show]=useState(false)
 const [env,setEnv]=useState(''),[pri,setPri]=useState(''),[grouping,setGroup]=useState(initial),[service,setService]=useState('')
 const project=view.project
 const list=project.tickets.filter(t=>{
 if(tab==='Assigned to me'&&t.owner!==session.username)return false
 if(tab==='Reported by me'&&t.requester!==session.username)return false
 if(tab==='Closed'&&t.status!=='Closed')return false
 if(grouping==='Open'&&!active(t)||grouping==='Reviews'&&!review(t)||grouping==='Human'&&group(t)!=='Human support'||grouping==='Urgent'&&(!active(t)||!['P1','P2'].includes(t.priority)))return false
 return (!env||env===t.environment)&&(!pri||pri===t.priority)&&(!service||service===t.service)&&['INC-'+t.id,t.title,t.service,t.owner,t.category,t.status].join(' ').toLowerCase().includes(query.toLowerCase())
 }).sort((a,b)=>b.updatedAt-a.updatedAt)
 function reset(){setGroup('');setTab('All tickets');setEnv('');setPri('');setService('');setQuery('')}
 return <>
 <div className="heading"><div><h1>Tickets</h1><p className="subtle">Track issues and review proposed solutions across your services.</p></div>
 {session.role!=='AUDITOR'&&<button className="primary" onClick={create}><Plus size={17}/>New ticket</button>}</div>
 <Metrics tickets={project.tickets} filter={key=>{reset();setGroup(grouping===key?'':key)}}/>
 <div className="panel noPad"><div className="heading controls"><Tabs items={['All tickets','Assigned to me','Reported by me','Closed']} active={tab} set={t=>{setTab(t);setGroup('')}}/>
 <div className="actions segment"><button className={layout==='list'?'on':''} onClick={()=>setLayout('list')} aria-label="List view"><List/></button><button className={layout==='board'?'on':''} onClick={()=>setLayout('board')} aria-label="Board view"><Columns3/></button></div></div>
 <div className="tools"><label className="search"><Search size={16}/><input aria-label="Search tickets" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Filter by keyword or ID"/></label>
 <button onClick={()=>show(!filters)} className={filters?'on':''}><SlidersHorizontal/>Filters</button>
 {(env||pri||service||grouping||query)&&<button className="link" onClick={reset}>{grouping?grouping+' ×':'Clear filters'}</button>}
 <span className="push subtle">{list.length} tickets</span><button className="icon" onClick={refresh} aria-label="Refresh tickets"><RefreshCw/></button></div>
 {filters&&<div className="actions filters"><select aria-label="Filter priority" value={pri} onChange={e=>setPri(e.target.value)}><option value="">All priorities</option><Options items={priorities}/></select><select aria-label="Filter environment" value={env} onChange={e=>setEnv(e.target.value)}><option value="">All environments</option><Options items={environments}/></select>
 <select aria-label="Filter service" value={service} onChange={e=>setService(e.target.value)}><option value="">All services</option><Options items={project.services.map(s=>s.name)}/></select></div>}
 {layout==='list'?<TicketTable items={list} open={open}/>:<Board items={list} open={open}/>}</div>
 </>
}
export function CompactList({items,open}:{items:Ticket[];open:(id:number)=>void}){
 return <div>{items.length?items.map(t=><button key={t.id} className="compact" onClick={()=>open(t.id)}><Priority value={t.priority}/><span><strong>{t.title}</strong><small>INC-{t.id} · {t.service}</small></span><Status value={t.status}/><Clock3 size={14}/><small>{relative(t.updatedAt)}</small><ChevronRight size={15}/></button>):<Empty>Nothing is waiting here.</Empty>}</div>
}
