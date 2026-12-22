import {useEffect,useState,useRef} from 'react'
import {createRoot} from 'react-dom/client'
import {LayoutDashboard,Ticket as TicketIcon,Bot,GitBranch,Server,ClipboardCheck,Workflow,BookOpen,ChartNoAxesCombined,ScrollText,Settings2,ChevronDown,ChevronRight,LogOut,Menu,X,Plus,PanelLeft,ShieldCheck,AlertTriangle,CircleHelp,CheckCircle2} from 'lucide-react'
import {api,session,signIn} from './api'
import {pretty,review,type Session,type View} from './types'
import {Tickets,NewTicket} from './Tickets'
import {TicketDetail} from './TicketDetail'
import {ProjectPage} from './Project'
import {Avatar,Dialog} from './ui'
import {Harbor,harborId,harborUsers} from './Harbor'
import './style.css'
import {DemoAccess} from './DemoAccess'

const routes=[
 ['Overview',LayoutDashboard],['Tickets',TicketIcon],['Agents',Bot],['Repositories',GitBranch],['Environments',Server],['Approvals',ClipboardCheck],['Pipelines',Workflow],['Knowledge',BookOpen],['Analytics',ChartNoAxesCombined],['Audit',ScrollText],['Settings',Settings2]
] as const
const names:Record<string,string>={Audit:'Audit log',Settings:'Project settings',Knowledge:'Knowledge base',Agents:'AI agents'}
const demoRoles:Record<string,string>={support:'Investigate and prepare fixes',requester:'Report and confirm issues',tester:'Approve and validate DEV',release:'Approve production or rollback',admin:'Manage projects and routes',auditor:'Inspect activity'}
const brand=<div className="brand"><img width={29} height={29} src="/mark.svg" alt=""/>SupportOps</div>
const localBuild=import.meta.env.MODE!=='cloud'
function App(){
 const [user,setUser]=useState<Session>(),[projects,setProjects]=useState<{id:string;name:string}[]>([]),[id,setId]=useState(''),[view,setView]=useState<View>()
 const [page,setPage]=useState('Tickets'),[number,setNumber]=useState<number>(),[modal,setModal]=useState(''),[filter,setFilter]=useState('')
 const [error,setError]=useState(''),[toast,setToast]=useState(''),[busy,setBusy]=useState(false),[collapsed,collapse]=useState(false),[mobile,setMobile]=useState(false)
 const [loginUser,setLoginUser]=useState('pilot.requester')
 const loginForm=useRef<HTMLFormElement>(null)
 const [filled,setFilled]=useState(false)
 const seq=useRef(0),inFlight=useRef(false)
 function go(name:string){setNumber(undefined);setPage(name);setModal('');setMobile(false);setFilter('');window.scrollTo(0,0)}
 function open(n:number){setNumber(n);setModal('');window.scrollTo(0,0)}
 function changeProject(next:string){seq.current++;setId(next);setView(undefined);localStorage.setItem('ops.project',next);history.replaceState(null,'','?project='+encodeURIComponent(next));go('Tickets')}
 async function refresh(target=id,preview=user?.evaluator){
   if(!target&&!preview)return
   const request=++seq.current
   try{
     const data=await api(preview?'evaluator':'projects/'+target)
     if(request===seq.current){setView(data);setError('')}
   }catch(e){if(request===seq.current)setError((e as Error).message)}
 }
 async function load(login?:Session){
   let s=login||await session()
   if(localBuild&&!s.username&&s.demo&&!sessionStorage.getItem('ops.logout'))s=await signIn('support','local-demo')
   setUser(s)
   if(!s.username){setId('');setView(undefined);return}
   if(s.evaluator){
     setId('');setProjects([]);go('Overview')
     await refresh('',true)
     return
   }
   const all=await api('projects');setProjects(all)
   const preferred=new URLSearchParams(location.search).get('project')||localStorage.getItem('ops.project')||(s.harbor?harborId:'')
   const next=all.find((p:{id:string})=>p.id===preferred)?.id||all[0]?.id||''
   setId(next);await refresh(next,false)
 }
 useEffect(()=>{load().catch(e=>setError(e.message))},[])
 useEffect(()=>{if(!id)return;const timer=setInterval(()=>{if(!inFlight.current&&!document.hidden)refresh(id)},6000);return()=>clearInterval(timer)},[id])
 useEffect(()=>{if(!toast)return;const timer=setTimeout(()=>setToast(''),3500);return()=>clearTimeout(timer)},[toast])
 useEffect(()=>{document.title=(number?'INC-'+number:page)+' · SupportOps'},[page,number])
 async function perform(fn:()=>Promise<any>){
   if(inFlight.current)return false
   inFlight.current=true;setBusy(true);setError('');setToast('')
   try{return await fn()}catch(e){setError((e as Error).message);return false}
   finally{inFlight.current=false;setBusy(false)}
 }
 function switchTo(name:string){
    perform(async()=>{
      await api('logout',{})
      seq.current++;setLoginUser(name);setProjects([]);setId('');setView(undefined);setModal('');setToast('')
      history.replaceState(null,'','?project='+harborId)
      await load()
    })
 }
 async function login(name:string,password:string){
   await perform(async()=>{seq.current++;setModal('');setView(undefined);setUser(undefined);setFilled(false)
    sessionStorage.removeItem('ops.logout')
    try{await load(await signIn(name,password))}catch(e){setUser(await session());throw e}
   })
 }
 async function post(url:string,data:unknown,message?:string){
   return perform(async()=>{
     seq.current++
     const result=await api('projects/'+id+url,data)
     await refresh()
     if(message)setToast(message)
     return result??true
   })
 }
 const t=view?.project.tickets.find(x=>x.id===number)
 const props=view&&user?{view,session:user,post,open,go,busy}:undefined
 const notification=error||toast
 const notice=notification?<div role="alert" className={'toast '+(error?'error':'')}>{error?<AlertTriangle/>:<CheckCircle2/>}{notification}<button className="icon" aria-label="Dismiss" onClick={()=>{setError('');setToast('')}}><X/></button></div>:null
 useEffect(()=>{
    const el=document.querySelector('dialog[open] .dialogbody')
    if(!el)return
    const warning=el.querySelector('.formError')||document.createElement('div')
    warning.className='formError'
    warning.setAttribute('role','alert')
    warning.textContent=error
    if(error){el.querySelector('.heading')?.after(warning);warning.scrollIntoView({block:'nearest'})}else warning.remove()
 },[error,modal])
 if(!user)return <div className="login">{brand}<p>{error||'Opening workspace…'}</p>{error&&<button onClick={()=>location.reload()}>Retry</button>}</div>
 const access=user.demoAccess
 function fillDemo(){
   const form=loginForm.current
   if(!form||!access)return
   for(const key of ['username','password'] as const){
     const input=form.elements.namedItem(key) as HTMLInputElement
     input.value=access[key]
   }
   setFilled(true)
   const submit=form.querySelector<HTMLButtonElement>('button.primary')
   submit?.focus({preventScroll:true})
   form.scrollIntoView({block:'nearest'})
 }
 if(!user.username)return <main className={access?'accessPage':'login'}>
 <div className={access?'accessShell':'stack'}>
 {!access&&brand}
 <form ref={loginForm} className="panel" onInput={()=>setFilled(false)} onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);login(String(f.get('username')),String(f.get('password')))}}>
 {access&&brand}
 <div><h1>{user.harbor?'Pilot sign in':'Sign in'}</h1>
 {access&&<p className="loginHint">{filled?'Demo account ready. Select Sign in to continue.':'Enter your credentials to open your workspace.'}</p>}</div>
 {user.harbor?<><small>Harbor Checkout · PostgreSQL pilot</small><label>Username<select name="username" autoComplete="username" value={loginUser} onChange={e=>setLoginUser(e.target.value)}>{harborUsers.map(u=><option key={u}>{u}</option>)}</select></label></>:<label>Username<input required name="username" autoComplete="username"/></label>}<label>Password<input name="password" type="password" required autoComplete="current-password"/></label><button className="primary" disabled={busy}>Sign in</button>
 {user.harbor&&<details className="harborHelp"><summary>Find my pilot password</summary><p>Open Pilot-Logins.cmd in AI-SupportOps-Platform and select your account, or run this command from the project folder.</p><code>.\Pilot.ps1 -Action Credentials -Account {loginUser}</code></details>}
 {localBuild&&user.demo&&<button type="button" onClick={()=>login('support','local-demo')}>Open local demo</button>}</form>
 {access&&<DemoAccess account={access} fill={fillDemo}/>}
 </div>{notice}</main>
 return <div className={'app '+(collapsed?'collapsed ':'')+(mobile?'mobileOpen':'')}>
 <header><button className="icon mobileOnly" aria-label="Open navigation" onClick={()=>setMobile(!mobile)}><Menu/></button>{brand}
 <div className="breadcrumb"><span>{user.org}</span><ChevronRight/>{user.evaluator?<strong>{view?.project.name}</strong>:<button className="bare" onClick={()=>setModal('projects')}>{view?.project.name||'Select project'}<ChevronDown/></button>}<ChevronRight/><span>{number?'INC-'+number:names[page]||page}</span></div>
 <div className="actions push">{user.demo&&<span className="demoLabel"><ShieldCheck size={15}/>Demo</span>}<button className="icon help" aria-label="Workflow help" onClick={()=>setModal('help')}><CircleHelp/></button>
 <button className="account bare" aria-label="Account menu" onClick={()=>setModal('account')}><Avatar name={user.username}/><span>{pretty(user.username)}</span><ChevronDown/></button></div></header>
 <nav className="side"><div className="project"><span className="projectMark">{view?.project.name.charAt(0)||'S'}</span><div><strong>{view?.project.name||'Workspace'}</strong><small>{view?.project.services.length||0} services</small></div></div>
 <div className="rail">{!user.evaluator&&<button className="switchProject" onClick={()=>{setMobile(false);setModal('projects')}}><ChevronDown/><span>Switch project</span></button>}{routes.filter(([name])=>!user.evaluator||name!=='Settings').map(([name,Icon],i)=><div key={name}>{[0,3,7].includes(i)&&<div className="railLabel">{i===0?'Workspace':i===3?'Delivery':'Insights'}</div>}
 <button title={names[name]||name} className={(page===name?'current ':'')+(name==='Settings'?'settingsLink':'')} onClick={()=>go(name)}><Icon/><span>{names[name]||name}</span>{name==='Approvals'&&!!view?.project.tickets.filter(review).length&&<b>{view.project.tickets.filter(review).length}</b>}</button></div>)}</div>
 <button className="collapse" onClick={()=>collapse(!collapsed)} title="Toggle sidebar"><PanelLeft/><span>Collapse sidebar</span></button></nav>
 {mobile&&<button className="scrim" aria-label="Close navigation" onClick={()=>setMobile(false)}/>}
 <main className="workspace">{view?.project.paused&&<div className="notice warn">Project automation is paused. Manual support remains available.</div>}
 {user.evaluator&&<div className="notice previewNotice" role="status"><ShieldCheck size={18}/>You're using a restricted demonstration account. Explore the platform using sample data.</div>}
 {user.evaluator&&!view?<p>{error?'Could not load the sample workspace.':'Opening sample workspace…'}</p>:<>
 {props&&view?.harbor&&(page==='Tickets'||t)&&<Harbor {...props} t={t} switchTo={switchTo}/>}
 {props&&view?(t?<TicketDetail {...props} key={t.id+'-'+user.username} t={t}/>:page==='Tickets'?<Tickets {...props} key={filter+id} initial={filter} refresh={()=>refresh()} create={()=>setModal('ticket')}/>:<ProjectPage {...props} key={page} page={page} filter={f=>{go('Tickets');setFilter(f)}}/>):<div className="panel">{id?'Loading project…':'No assigned projects.'}<button onClick={()=>setModal('projects')}>Projects</button></div>}
 </>}
 </main>
 {modal==='ticket'&&props&&<NewTicket {...props} close={()=>setModal('')}/>}
 {modal==='projects'&&<Dialog title="Projects" close={()=>setModal('')}>{projects.map(p=><button className="compact" key={p.id} onClick={()=>{changeProject(p.id);refresh(p.id)}}><span>{p.name}<small>{p.id}</small></span><ChevronRight/></button>)}
 {user.role==='ADMIN'&&<form onSubmit={e=>{e.preventDefault();const name=new FormData(e.currentTarget).get('name');perform(async()=>{const value=await api('projects',{name});setProjects(await api('projects'));changeProject(value.id);await refresh(value.id);go('Settings')})}}><label>New project<input required maxLength={80} name="name"/></label><button className="primary" disabled={busy}><Plus/>Create project</button></form>}</Dialog>}
 {modal==='account'&&<Dialog title={user.demo?'Switch demo role':'Account'} close={()=>setModal('')}>
 <p>Signed in as {user.username} · {user.role}</p>{localBuild&&user.demo&&Object.entries(demoRoles).map(([role,detail])=><button key={role} className="compact" disabled={busy||user.username===role} onClick={()=>login(role,'local-demo')}><Avatar name={role}/><span>{pretty(role)}<small>{detail}</small></span><ChevronRight/></button>)}
 <button className="logout" onClick={()=>perform(async()=>{await api('logout',{});sessionStorage.setItem('ops.logout','1');setModal('');go('Tickets');setProjects([]);await load()})}><LogOut/>Sign out</button></Dialog>}
 {modal==='help'&&<Dialog title="How to resolve a ticket" close={()=>setModal('')}><ol><li>Open a ticket, review the investigation and request a suggestion.</li><li>If the user is still affected, Support can prepare a change. The first suggestion counts toward the three-solution limit.</li><li>A Tester approves DEV, then records the manual validation. A separate Release reviewer approves a production change.</li><li>After three failures, share the initial findings with the verified recipient. Support can accept and record a human fix.</li><li>Confirm recovery. A second reviewer can publish the lesson for compatible cases.</li></ol>{user.demo&&<div className="notice">Switch roles from the account menu. DEV uses local test fixtures. Releases and rollback are simulated.</div>}</Dialog>}
 {notice}{busy&&<div className="loading" aria-label="Saving" role="progressbar"/>}</div>
}
createRoot(document.getElementById('root')!).render(<App/>)
