import type {Session} from './types'
let csrf=''
export async function api(path:string,payload?:unknown){
 const form=payload instanceof URLSearchParams
 const response=await fetch('/api/'+path,{
   method:payload===undefined?'GET':'POST',
   headers:payload===undefined?{}:{'X-CSRF-TOKEN':csrf,'Content-Type':form?'application/x-www-form-urlencoded':'application/json'},
   body:form?payload:JSON.stringify(payload)
 })
 const raw=await response.text()
 let data
 try{data=raw?JSON.parse(raw):undefined}catch{throw Error('Unexpected server response. Check the API connection.')}
 if(!response.ok)throw Error(data?.message||({401:'Sign in again to continue.',403:'Access denied or session expired. Refresh to sign in again.',429:'Too many attempts. Wait one minute before trying again.'} as Record<number,string>)[response.status]||'Request failed. Check the form and try again.')
 return data
}
export async function session():Promise<Session>{
 const s=await api('session');csrf=s.csrf;return s
}
export async function signIn(username:string,password:string){
 await session()
 await api('login',new URLSearchParams({username,password}))
 return session()
}
