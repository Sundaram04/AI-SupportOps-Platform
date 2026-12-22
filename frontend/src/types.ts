export type DemoLogin={username:string;password:string}
export type Session={harbor:boolean;username:string;role:string;accounts:Record<string,string>;demo:boolean;csrf:string;org:string;evaluator:boolean;demoAccess?:DemoLogin}
export type Service={name:string;category:string;provider:string;team:string;channel:string;backup:string;backupChannel:string;ackMinutes:number;verified:boolean;repo:string;branch:string;revision:string;release:string;signal:string;alert:string;alertAt:number;observedAt:number;syncedAt:number;syncStatus:string;indexed:number}
export type Attempt={number:number;author:string;kind:string;action:string;diff:string;test:string;risk:string;rollback:string;digest:string;model:string;outcome:string;createdAt:number;devApprover:string;prodApprover:string;source:string}
export type Run={id:string;state:string;stage:string;detail:string;artifact:string;attempt:number;started:number;ended:number;actor:string}
export type Ticket={id:number;title:string;description:string;priority:string;service:string;environment:string;category:string;status:string;owner:string;requester:string;createdAt:number;updatedAt:number;dueAt:number;closedAt:number;ackDue:number;acceptedAt:number;attempts:Attempt[];runs:Run[];notes:{actor:string;text:string;at:number}[];summary:string;hypothesis:string;evidence:string;resolution:string;handoff:string;parent:number|null;reason:string;contact:string;backup:string;release:string;modelCalls:number}
export type Lesson={title:string;service:string;fix:string;status:string;owner:string;version:number;ticket:number;expires:number;release:string;proof:string;reviewer:string}
export type Project={id:string;name:string;members:string[];services:Service[];tickets:Ticket[];lessons:Lesson[];paused:boolean;modelAccess:boolean;modelLimit:number}
export type Audit={id:number;ticket:number;action:string;actor:string;detail:string;at:number}
export type View={harbor:boolean;project:Project;demo:boolean;gemini:boolean;bridge:boolean;live:boolean;history:Audit[]}
export type Props={view:View;session:Session;post:(url:string,data:unknown,message?:string)=>Promise<any>;open:(id:number)=>void;go:(page:string)=>void;busy:boolean}
export const domains=['Public cloud','Private cloud','DevOps','Development','Production support']
export const environments=['DEV','QA','Staging','Production']
export const priorities=['P1','P2','P3','P4']
export const date=(value:number)=>value?new Date(value).toLocaleString(undefined,{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}):'—'
export const relative=(time:number)=>{
 const m=Math.floor((Date.now()-time)/60000)
 return m<=0?'Just now':m<60?m+' min ago':m<1440?Math.floor(m/60)+' hr ago':Math.floor(m/1440)+' d ago'
}
export const active=(t:Ticket)=>!['Closed','Linked'].includes(t.status)
export const review=(t:Ticket)=>['DEV review','Production review','DEV validation'].includes(t.status)
export const group=(t:Ticket)=>!active(t)?'Done':t.status.includes('Human')||t.status.includes('Handoff')?'Human support':review(t)?'Review':t.status==='Investigating'?'New':'In progress'
export const pretty=(name:string)=>name.charAt(0).toUpperCase()+name.slice(1).toLowerCase()
export const tone=(value:string)=>/Closed|Passed|Published|Healthy|Confirmed/.test(value)?'green':/Failed|Blocked|Unknown|Handoff|Suspended|P1/.test(value)?'red':/review|validation|P2|Human|Pending|Draft|Needs/.test(value)?'amber':/Linked|P4|Cancelled/.test(value)?'gray':'blue'
