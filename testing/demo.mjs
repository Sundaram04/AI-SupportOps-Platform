// Run the existing API suite on a fresh in-memory demo, never the user's demo.
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {existsSync,readFileSync,readdirSync,writeFileSync,mkdirSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {setTimeout as delay} from 'node:timers/promises'

const root='C:/Program Files/JetBrains'
const dir=[process.env.JAVA_HOME,...(existsSync(root)?readdirSync(root).map(n=>join(root,n,'jbr')):[])].find(d=>d&&existsSync(join(d,'release'))&&/JAVA_VERSION="21\./.test(readFileSync(join(d,'release'),'utf8')))
const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>!/^(DB_|SUPPORT_|OPS_|SPRING_|GITHUB_|ALLOW_LIVE|JAVA_TOOL|GOOGLE_|GEMINI)/i.test(k)))
let port=''
const child=spawn(join(dir,'bin/java.exe'),['-jar',resolve('../backend/target/supportops-0.1.0.jar'),'--server.address=127.0.0.1','--server.port=0','--spring.datasource.url=jdbc:h2:mem:demoCheck'],{env,windowsHide:true,stdio:['ignore','pipe','ignore']})
child.stdout.on('data',buffer=>{port=buffer.toString().match(/Tomcat started on port (\d+)/)?.[1]||port})
try{
 for(let n=0;n<120&&!port;n++)await delay(500)
 if(!port)throw Error('Demo startup failed')
 await delay(1600)
 const tests=spawn(process.execPath,['--test','--test-reporter=spec','test/workflow.test.mjs'],{cwd:resolve('../frontend'),env:{...env,SUPPORT_TEST_PORT:port},windowsHide:true,stdio:['ignore','pipe','pipe']})
 let output=''
 tests.stdout.on('data',c=>output+=c)
 tests.stderr.on('data',c=>output+=c)
 const [exit]=await once(tests,'exit')
 console.log(output)
 mkdirSync('reports',{recursive:true})
 writeFileSync('reports/demo.txt',output)
 if(exit!==0)process.exitCode=1
} finally {if(child.exitCode===null)child.kill()}
