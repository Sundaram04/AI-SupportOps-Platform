// Run from testing/ against a local Docker engine. Never connects to an operator database.
import {spawnSync} from 'node:child_process'
import {mkdtempSync,unlinkSync,rmdirSync,existsSync} from 'node:fs'
import {join,delimiter,resolve} from 'node:path'
import {homedir,tmpdir} from 'node:os'
import {randomBytes} from 'node:crypto'
import {setTimeout as sleep} from 'node:timers/promises'
import assert from 'node:assert/strict'
import {chromium} from 'playwright'

const id='supportops-proof-'+randomBytes(6).toString('hex')
const image='ai-supportops:render-verify', database='postgres:17.9-bookworm'
const testDir=mkdtempSync(join(tmpdir(),id)), trust=join(testDir,'trusted.jks')
const env={...process.env}
for(const name of Object.keys(env))if(/^(PG|DB_|GEMINI|GOOGLE_|SUPPORT_|SPRING_|OPS_|JAVA_TOOL_OPTIONS|_JAVA_OPTIONS)/i.test(name))delete env[name]
function run(binary,args,input){
  const child=spawnSync(binary,args,{input,env,windowsHide:true,encoding:'utf8',timeout:90000})
  if(child.status!==0)throw Error(binary+' '+args[0]+' failed during '+stage)
  return child.stdout.trim()
}
const docker=(...args)=>run('docker',args)
const password=()=>randomBytes(32).toString('base64url')
const login=password()
let db,app,browser,network,stage='initialization'
const sql=q=>docker('exec',db,'psql','-XAt','-v','ON_ERROR_STOP=1','-U','postgres','-d','test','-c',q)
async function ready(){
  const address=docker('port',app,'10123/tcp')
  assert.match(address,/^127\.0\.0\.1:\d+$/)
  const url='http://'+address
  for(let i=0;i<160;i++){
    if(i%10===0 && docker('inspect','-f','{{.State.Running}}',app)!=='true')break
    try{
      const r=await fetch(url+'/healthz',{signal:AbortSignal.timeout(3000)})
      if(r.status===200 && await r.text()==='UP')return url
    }catch{}
    await sleep(650)
  }
  throw Error('Readiness failed')
}
async function signIn(url){
  const page=await browser.newPage()
  await page.goto(url+'/?project=missing')
  await page.locator('input[name=username]').fill('cloudqa')
  await page.locator('input[name=password]').fill(login)
  await page.getByRole('button',{name:'Sign in',exact:true}).click()
  await page.getByRole('button',{name:'Account menu'}).waitFor({timeout:15000})
  return page
}
try{
  if(env.DOCKER_HOST || !['desktop-linux','default'].includes(docker('context','show')))throw Error('Use a local Docker engine')
  assert.match(docker('context','inspect','--format','{{.Endpoints.docker.Host}}'),/^(npipe|unix):/)
  stage='TLS database setup'
  network=docker('network','create',id)
  env.POSTGRES_PASSWORD=password()
  db=docker('run','--pull=never','-d','--name',id+'-db','--network',id,'--network-alias','pgtest',
    '--tmpfs','/var/lib/postgresql/data:rw,size=384m','-e','POSTGRES_PASSWORD','-e','POSTGRES_DB=test',
    database,'bash','-ec',
    'openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj /CN=pgtest -addext subjectAltName=DNS:pgtest -keyout /tmp/db.key -out /tmp/db.crt 2>/dev/null; '+
    'chmod 600 /tmp/db.key; chown postgres /tmp/db.key; exec docker-entrypoint.sh postgres -c ssl=on -c ssl_cert_file=/tmp/db.crt -c ssl_key_file=/tmp/db.key')
  for(let i=0;i<60;i++){
    try{docker('exec',db,'pg_isready','-h','127.0.0.1','-d','test','-U','postgres');break}catch{await sleep(500)}
  }
  const publicCert=docker('exec',db,'cat','/tmp/db.crt')
  run('keytool',['-importcert','-noprompt','-storetype','JKS','-keystore',trust,'-storepass','changeit'],publicCert+'\n')
  stage='ephemeral authentication'
  const repo=join(homedir(),'.m2','repository')
  const cp=['org/springframework/security/spring-security-crypto/7.1.1/spring-security-crypto-7.1.1.jar',
            'commons-logging/commons-logging/1.3.6/commons-logging-1.3.6.jar'].map(s=>join(repo,s)).join(delimiter)
  const hash=run('java',['-cp',cp,resolve('../tools/PilotHashes.java')],login+'\n')
  assert.ok(hash.startsWith('$2')&&hash.length===60)
  env.SUPPORT_ACCOUNTS='cloudqa:ADMIN:'+hash
  env.DB_PASSWORD=env.POSTGRES_PASSWORD
  stage='production container startup'
  app=docker('create','--pull=never','--network',id,'--name',id+'-app','--memory','512m','--cpus','1',
    '-p','127.0.0.1::10123','-e','PORT=10123','-e','DB_USER=postgres','-e','DB_URL=jdbc:postgresql://pgtest:5432/test',
    '-e','DB_PASSWORD','-e','SUPPORT_ACCOUNTS','-e','SUPPORT_MODEL=none',
    '-e','JAVA_TOOL_OPTIONS=-Djavax.net.ssl.trustStore=/tmp/trusted.jks -Djavax.net.ssl.trustStoreType=JKS',image)
  docker('cp',trust,app+':/tmp/trusted.jks')
  docker('start',app)
  let url=await ready()
  assert.equal(docker('inspect','-f','{{.Config.User}}',app),'10001:10001')
  assert.equal(sql('SELECT count(*) FROM flyway_schema_history WHERE success AND version=\'1\''),'1')
  assert.equal(sql('SELECT environment FROM instance_mode'),'connected')
  assert.equal(sql('SELECT count(*) FROM workspaces'),'0')
  assert.equal(sql("SELECT count(*)>0 AND bool_and(ssl) FROM pg_stat_ssl JOIN pg_stat_activity USING(pid) WHERE datname='test' AND client_addr IS NOT NULL"),'t')
  console.log('PASS non-root 512 MiB container, PORT, readiness, TLS PostgreSQL, Flyway V1, empty connected workspace')
  stage='HTTP authorization'
  const info=await fetch(url+'/api/session')
  const cookie=info.headers.get('set-cookie')||''
  for(const flag of ['__Host-SupportOps=','Secure','HttpOnly','SameSite=Strict','Path=/'])assert.ok(cookie.includes(flag))
  const session=await info.json()
  assert.ok(!session.demo&&!session.harbor&&!session.username&&Object.keys(session.accounts).length===0)
  assert.equal((await fetch(url+'/api/projects')).status,401)
  assert.equal((await fetch(url+'/api/login',{method:'POST'})).status,403)
  const foreign=await fetch(url+'/api/session',{headers:{Origin:'https://other.invalid'}})
  assert.equal(foreign.headers.get('access-control-allow-origin'),null)
  const headers={'X-CSRF-TOKEN':session.csrf,Cookie:cookie.split(';')[0]}
  assert.equal((await fetch(url+'/api/login',{method:'POST',headers,body:new URLSearchParams({username:'support',password:'local-demo'})})).status,401)
  console.log('PASS cookies, anonymous API denial, CSRF, origin isolation and demo account rejection')
  stage='browser login and ticket persistence'
  browser=await chromium.launch({headless:true})
  const page=await signIn(url)
  const project=await page.evaluate(async()=>{
    const info=await (await fetch('/api/session')).json()
    async function post(path,data){
      const response=await fetch('/api/projects'+path,{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-TOKEN':info.csrf},body:JSON.stringify(data)})
      if(!response.ok)throw Error('Unexpected HTTP status '+response.status)
      return response.text()
    }
    const path='/'+JSON.parse(await post('',{name:'Disposable deployment check'})).id
    await post(path+'/services',{name:'Checkout',category:'Development',provider:'Application',repo:'',branch:'main',release:'r1',ackMinutes:15,team:'QA',channel:'lab',backup:'lab',backupChannel:'lab',verified:true})
    const ticket=JSON.parse(await post(path+'/tickets',{title:'Synthetic test cart',description:'Synthetic test checkout failure',priority:'P3',environment:'DEV',service:'Checkout'}))
    await post(path+'/tickets/'+ticket.id,{action:'suggest',attempt:0})
    return path.slice(1)
  })
  await page.goto(url+'/?project='+project)
  await page.getByText('Synthetic test cart',{exact:true}).first().waitFor()
  await page.reload()
  await page.getByText('Advice offered',{exact:true}).first().waitFor()
  await page.close()
  const before=sql('SELECT count(*) FROM activity')
  assert.ok(Number(before)>=4)
  console.log('PASS Chromium login, project and ticket creation, local playbook advice and reload')
  stage='restart'
  docker('restart','-t','10',app)
  url=await ready()
  assert.equal(sql('SELECT count(*) FROM flyway_schema_history WHERE success'),'1')
  assert.equal(sql('SELECT count(*) FROM activity'),before)
  const after=await signIn(url)
  await after.getByText('Synthetic test cart',{exact:true}).first().waitFor()
  console.log('PASS application restart, migration not repeated, ticket and audit retained')
  stage='database offline'
  docker('stop','-t','4',db)
  const response=await fetch(url+'/healthz',{signal:AbortSignal.timeout(15000)})
  assert.equal(response.status,503)
  assert.equal(await response.text(),'DOWN')
  console.log('PASS database outage returns 503 with no diagnostic details')
}catch(error){
  console.error('FAILED during',stage,error.name,error.message.split('\n')[0].slice(0,110))
  if(app){
    const logs=docker('logs',app)
    console.error('Exception types:',[...new Set(logs.match(/\b\w+Exception\b/g)||[])].join(', '))
  }
  process.exitCode=1
}finally{
  await browser?.close()
  for(const container of [app,db])if(container&&/^[a-f0-9]{64}$/.test(container))docker('rm','-fv',container)
  if(network&&/^[a-f0-9]{64}$/.test(network))docker('network','rm',network)
  if(existsSync(trust))unlinkSync(trust)
  rmdirSync(testDir)
}
