import {spawn,spawnSync} from 'node:child_process'
import {mkdtempSync,existsSync,readdirSync,rmSync,readFileSync} from 'node:fs'
import {tmpdir,homedir} from 'node:os'
import {join,resolve} from 'node:path'
import {randomBytes} from 'node:crypto'
import {setTimeout as delay} from 'node:timers/promises'
import {once} from 'node:events'
import assert from 'node:assert/strict'
import {openLab} from './lab.mjs'

const random=()=>randomBytes(24).toString('hex')
const baseEnv=Object.fromEntries(Object.entries(process.env).filter(([name])=>!/^(GOOGLE|GEMINI|SUPPORT_|SPRING_|DB_|PG|GITHUB_|ALLOW_LIVE|OPS_BRIDGE|AWS_|AZURE_|JDK_JAVA_OPTIONS|JAVA_TOOL_OPTIONS|_JAVA_OPTIONS|JAVA_OPTS)/i.test(name)))
const home=homedir(), ide='C:/Program Files/JetBrains'
function jdk(){
  const dirs=[process.env.JAVA_HOME,...(existsSync(ide)?readdirSync(ide).map(n=>join(ide,n,'jbr')):[])]
  const dir=dirs.find(d=>d&&existsSync(join(d,'release'))&&/JAVA_VERSION="21\./.test(readFileSync(join(d,'release'),'utf8')))
  if(!dir)throw Error('Select JDK 21 using JAVA_HOME.')
  return dir
}
function exec(file,args,{input,env=baseEnv}={}){
  const p=spawnSync(file,args,{encoding:'utf8',windowsHide:true,env,input,timeout:90000})
  if(p.status!==0)throw Error('Failed: '+file+' '+args[0]+' exit '+String(p.status)+' '+(p.error?.code||''))
  return p.stdout.trim()
}
export const roles=['admin','support','requester','tester','release','auditor','stranger']
export async function setup(live,key){
 const service='supportops-e2e-'+random().slice(0,12)
 const tmp=mkdtempSync(join(tmpdir(),'supportops-e2e-'))
 const path=jdk(),java=join(path,'bin','java.exe'),keytool=join(path,'bin','keytool.exe')
 const jar=resolve('../backend/target/supportops-0.1.0.jar')
 const secrets=Object.fromEntries(roles.map(r=>[r,random().slice(0,43)]))
 const model=live?process.env.GEMINI_MODEL||'gemini-3.5-flash-lite':'gemini-3.5-flash-lite'
 assert.ok(/^gemini-[a-z0-9.-]+$/.test(model))
 let app,container,lab,port,log=[],api,accounts
 const hook=random(),token=random(),passphrase=random(),dbPassword=random()
 const pfx=join(tmp,'loopback.p12')
 async function stop(){
  if(app && app.exitCode===null && !app.killed){
    const done=once(app,'exit')
    app.kill()
    await done
  }
 }
 async function cleanup(){
   await stop()
   lab?.close()
   if(container)exec('docker',['stop','-t','3',container])
   rmSync(tmp,{recursive:true,force:true,maxRetries:4,retryDelay:250})
 }
 async function boot(){
   const config=lab.project?JSON.stringify({network:{kind:'alertmanager',project:lab.project,service:'Edge network',environment:'DEV',key:hook}}):'{}'
   const env={...baseEnv,DB_USER:'qa',DB_PASSWORD:dbPassword,DB_URL:'jdbc:postgresql://127.0.0.1:'+port+'/sandbox?sslmode=disable',
    SUPPORT_ACCOUNTS:accounts,SUPPORT_DEMO:'false',SUPPORT_ORG:service,SUPPORT_EVENT_KEYS:config,
    SUPPORT_MODEL:'google-genai',GEMINI_API_KEY:live?key:'fixture-only',GEMINI_MODEL:model,
    OPS_BRIDGE_URL:lab.url,OPS_BRIDGE_TOKEN:token,ALLOW_LIVE_RELEASES:'true',SCAN_INTERVAL_MS:'600000'}
   // A fresh truststore contains only the local fixture certificate for offline runs.
   // In live mode the platform CAs are also needed for Google's endpoint.
   const trust=join(tmp,'trusted.p12')
   if(!live)env.GOOGLE_GEMINI_BASE_URL=lab.url
   const args=['-Djavax.net.ssl.trustStore='+trust,'-Djavax.net.ssl.trustStorePassword=changeit','-jar',jar,
     '--server.address=127.0.0.1','--server.port=0','--spring.ai.google.genai.chat.model='+model,
     '--spring.ai.google.genai.chat.options.model='+model,'--spring.ai.google.genai.chat.options.temperature=0.15',
     '--spring.ai.google.genai.chat.temperature=0.15','--spring.ai.retry.max-attempts=1','--spring.ai.google.genai.chat.options.max-output-tokens=1600']
   let current=''
   app=spawn(java,args,{env,cwd:tmp,windowsHide:true,stdio:['ignore','pipe','pipe']})
   const observe=chunk=>{
     const text=chunk.toString()
     // Capture diagnostic categories only, never provider messages or prompts.
     const code=text.match(/(?:\b(?:400|401|403|404|429|500|503)\b|[A-Za-z.]+Exception|[A-Z_]+_EXHAUSTED)/g)
     if(code)log.push(...code.slice(0,4))
     if(text.includes('Model proposal rejected:'))log.push(text.match(/Model proposal rejected: [\w]+/)?.[0])
     const found=text.match(/Tomcat started on port (\d+)/)
     if(found)current='http://127.0.0.1:'+found[1]
   }
   app.stdout.on('data',observe);app.stderr.on('data',observe)
   for(let i=0;i<240;i++){
     if(app.exitCode!==null)break
     if(current){
       try{
         const session=await fetch(current+'/api/session').then(r=>r.json())
         if(session.org===service&&!session.demo){api=current;await delay(750);return}
       }catch{}
     }
     await delay(250)
   }
   throw Error('Test app startup failed '+log.slice(-12).join(' '))
 }
 try{
   assert.ok(existsSync(jar),'Run the application build first')
   const context=exec('docker',['context','show'])
   assert.ok(['desktop-linux','default'].includes(context) && !baseEnv.DOCKER_HOST)
   assert.ok(exec('docker',['context','inspect',context,'--format','{{.Endpoints.docker.Host}}']).startsWith('npipe:'))
   const image='postgres:17.9-bookworm'
   // This disposable database has no host volume, inherits no pilot credential and uses an ephemeral local port.
   container=exec('docker',['run','--pull=never','-d','--rm','--name',service,'--label','supportops.testing=true',
     '--tmpfs','/var/lib/postgresql/data:rw,size=384m','-p','127.0.0.1::5432','-e','POSTGRES_USER=qa','-e','POSTGRES_DB=sandbox','-e','POSTGRES_PASSWORD',image],
     {env:{...baseEnv,POSTGRES_PASSWORD:dbPassword}})
   assert.match(container,/^[0-9a-f]{64}$/)
   const binding=exec('docker',['port',container,'5432/tcp'])
   assert.match(binding,/^127\.0\.0\.1:\d+$/)
   port=binding.split(':').at(-1)
   const cert=join(tmp,'loopback.crt'), trust=join(tmp,'trusted.p12')
   exec(keytool,['-genkeypair','-alias','fixture','-keyalg','RSA','-keysize','2048','-ext','SAN=IP:127.0.0.1','-dname','CN=127.0.0.1','-validity','1','-storetype','PKCS12','-keystore',pfx,'-storepass:env','TEST_TLS'],{env:{...baseEnv,TEST_TLS:passphrase}})
   exec(keytool,['-exportcert','-alias','fixture','-keystore',pfx,'-storepass:env','TEST_TLS','-file',cert],{env:{...baseEnv,TEST_TLS:passphrase}})
   if(live)exec(keytool,['-importkeystore','-srckeystore',join(path,'lib','security','cacerts'),'-srcstorepass','changeit','-destkeystore',trust,'-deststorepass','changeit','-deststoretype','PKCS12','-noprompt'])
   exec(keytool,['-importcert','-alias','fixture','-keystore',trust,'-storepass','changeit','-file',cert,'-noprompt'])
   lab=await openLab({pfx,passphrase,token,live})
   const maven=join(home,'.m2','repository')
   const cp=[join(maven,'org/springframework/security/spring-security-crypto/7.1.1/spring-security-crypto-7.1.1.jar'),join(maven,'commons-logging/commons-logging/1.3.6/commons-logging-1.3.6.jar')].join(';')
   const hashes=exec(java,['-cp',cp,resolve('../tools/PilotHashes.java')],{input:Object.values(secrets).join('\n')+'\n'}).split(/\r?\n/)
   assert.equal(hashes.length,roles.length)
   accounts=roles.map((r,i)=>['qa.'+r,r==='stranger'?'REQUESTER':r.toUpperCase(),hashes[i]].join(':')).join(',')
   await boot()
   return {get url(){return api},secrets,lab,hook,model,log,cleanup,
     async restart(){await stop();await boot()},
     persisted(){return exec('docker',['exec',container,'psql','-XAt','-U','qa','-d','sandbox','-c','SELECT count(*) FROM activity'])}}
 } catch(error){await cleanup();throw error}
}
