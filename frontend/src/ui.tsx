import {useEffect,useRef,type ReactNode} from 'react'
import {X,Inbox,ArrowUp,ArrowDown,Equal,AlertCircle} from 'lucide-react'
import {date,tone,type Audit} from './types'
export function Dialog({title,close,children,large=false}:{title:string;close:()=>void;children:ReactNode;large?:boolean}){
 const ref=useRef<HTMLDialogElement>(null)
 useEffect(()=>{let el=ref.current!;el.showModal();return()=>el.close()},[])
 return <dialog ref={ref} className={large?'wide':''} onCancel={e=>{e.preventDefault();close()}} onClick={e=>{if(e.target===e.currentTarget)close()}}>
   <div className="dialogbody"><div className="heading"><h2>{title}</h2><button aria-label="Close dialog" className="icon" onClick={close}><X/></button></div>{children}</div>
 </dialog>
}
export function Empty({children}:{children:ReactNode}){return <div className="empty"><Inbox size={34}/><div>{children}</div></div>}
export function Status({value}:{value:string}){return <span className={'pill '+tone(value)}><i/>{value}</span>}
export function Priority({value}:{value:string}){
 const Icon=value==='P1'?AlertCircle:value==='P2'?ArrowUp:value==='P3'?Equal:ArrowDown
 return <span className={'priority '+tone(value)}><Icon size={15} strokeWidth={2.5}/>{value}</span>
}
export function Avatar({name}:{name:string}){return <span className="avatar" data-tone={name.length%4}>{name.split(/[ -]/).slice(0,2).map(x=>x[0]).join('').toUpperCase()}</span>}
export function Counter({value}:{value:number}){return <span className="counter"><span>{[1,2,3].map(i=><i key={i} className={value>=i?value===3?'limit':'used':''}/>)}</span>{value}/3</span>}
export function Options({items}:{items:string[]}){return items.map(x=><option key={x} value={x}>{x}</option>)}
export function History({items}:{items:Audit[]}){return items.length?<div className="timeline">{items.map(e=><div className="event" key={e.id}><Avatar name={e.actor}/><div><strong>{e.action}</strong> {e.ticket?' · INC-'+e.ticket:''}<small>{e.actor} · {date(e.at)}</small><p>{e.detail}</p></div></div>)}</div>:<Empty>No activity recorded.</Empty>}
export function Tabs({items,active,set}:{items:string[];active:string;set:(name:string)=>void}){return <div className="tabs">{items.map(item=><button key={item} onClick={()=>set(item)} className={item===active?'selected':''}>{item}</button>)}</div>}
export function Section({name,children}:{name:string;children:ReactNode}){return <section className="panel"><h3>{name}</h3>{children}</section>}
