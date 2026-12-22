import {useEffect,useState} from 'react'
import {ArrowRight,Check,Copy,Eye,EyeOff,ShieldCheck,Ticket} from 'lucide-react'
import type {DemoLogin} from './types'
import './demo-access.css'

export function DemoAccess({account,fill}:{account:DemoLogin;fill:()=>void}){
 const [visible,show]=useState(false)
 const [feedback,setFeedback]=useState('')
 useEffect(()=>{
   if(!feedback)return
   const timer=setTimeout(()=>setFeedback(''),3500)
   return ()=>clearTimeout(timer)
 },[feedback])
 async function copy(field:keyof DemoLogin){
   try{
     await navigator.clipboard.writeText(account[field])
     setFeedback(field==='username'?'Username copied':'Password copied')
   }catch{setFeedback('Copy unavailable. Select the value or use Explore Demo Account.')}
 }
 function copyButton(field:keyof DemoLogin){
   const copied=feedback.toLowerCase()===field+' copied'
   return <button type="button" className="icon" aria-label={'Copy '+field} title={'Copy '+field} onClick={()=>copy(field)}>
     {copied?<Check/>:<Copy/>}
   </button>
 }
 return <section className="demoAccess" aria-labelledby="demo-title">
   <span className="accessBadge"><Ticket size={15}/>Demo Account</span>
   <h2 id="demo-title">Evaluator Demo Access</h2>
   <p>Recruiters and interviewers can try SupportOps with the demo account below. No registration required.</p>
   <dl className="demoCredentials">
     <div><dt>Username</dt><dd><code>{account.username}</code>{copyButton('username')}</dd></div>
     <div><dt>Password</dt><dd><code>{visible?account.password:'••••••••••••'}</code>
       <button type="button" className="icon" aria-label={visible?'Hide demo password':'Show demo password'} onClick={()=>show(!visible)}>{visible?<EyeOff/>:<Eye/>}</button>
       {copyButton('password')}</dd></div>
   </dl>
   <button className="explore" type="button" onClick={()=>{show(false);setFeedback('Demo credentials filled. Select Sign in to continue.');fill()}}>
     Explore Demo Account <ArrowRight/>
   </button>
   <div className="accessNote" role="status"><ShieldCheck size={16}/>{feedback||'Read-only access to sample data.'}</div>
 </section>
}
