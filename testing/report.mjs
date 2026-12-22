import {readdirSync,readFileSync,writeFileSync,existsSync} from 'node:fs'
import assert from 'node:assert/strict'
const out='reports/'
const file=p=>readFileSync(p,'utf8')
const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const offline=JSON.parse(file(out+'offline.json'))
const live=existsSync(out+'gemini.json')?JSON.parse(file(out+'gemini.json')):null
const dir='../backend/target/surefire-reports/'
const java=[]
for(const name of readdirSync(dir).filter(n=>/^TEST-io\.supportops\..*\.xml$/.test(n))){
 const xml=file(dir+name)
 assert.match(xml,/<testsuite [^>]*failures="0"/)
 assert.match(xml,/<testsuite [^>]*errors="0"/)
 assert.match(xml,/<testsuite [^>]*skipped="0"/)
 for(const attrs of xml.matchAll(/<testcase\s+([^>]+)/g)){
    const method=attrs[1].match(/\bname="([^"]+)"/)[1]
    const readable=method[0].toUpperCase()+method.slice(1).replace(/([a-z])([A-Z])/g,(_,a,b)=>a+' '+b.toLowerCase())
    java.push({name:readable,status:'PASS',ms:Math.round(+attrs[1].match(/\btime="([^"]+)"/)[1]*1000),detail:method})
 }
}
assert.ok(java.length>0)
const demo=file(out+'demo.txt')
const demoCases=[...demo.matchAll(/✔ (.+) \(([\d.]+)ms\)/g)].map(m=>({name:m[1],status:'PASS',ms:Math.round(+m[2])}))
assert.ok(demoCases.length&&demo.includes('fail 0'))
const groups=[...(live?[['Live Gemini',live.results]]:[]),['Local integration',offline.results.filter(t=>!t.name.startsWith('Chromium'))],['Browser',offline.results.filter(t=>t.name.startsWith('Chromium'))],['Demo API',demoCases],['Java',java]]
const checks=groups.flatMap(([group,items])=>items.map(t=>({...t,group})))
const failed=checks.filter(t=>t.status!=='PASS')
const pass=checks.length-failed.length
const xml='<testsuite name="SupportOps" tests="'+checks.length+'" failures="'+failed.length+'">\n'+checks.map(t=>'<testcase classname="'+esc(t.group)+'" name="'+esc(t.name)+'" time="'+t.ms/1000+'">'+(t.status!=='PASS'?'<failure message="'+esc(t.detail)+'"/>':'')+'</testcase>').join('\n')+'\n</testsuite>\n'
writeFileSync(out+'junit.xml',xml)
const pictures=['01-proposal','02-dev','03-release','04-mobile','05-handoff'].filter(n=>existsSync(out+n+'.png'))
const captions=['Review a change','Verify DEV','Simulated release','Mobile confirmation','Escalation brief']
const token=live?.runs.find(x=>x.stage==='DEV')?.artifact
const matched=token&&live?.runs.some(x=>x.stage==='Production'&&x.artifact===token&&x.state==='Passed')
const html='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>SupportOps | Checkout test report</title><style>'+file('report.css')+'</style></head><body>'+
'<header><div><b>SupportOps</b><span> / &nbsp; Quality engineering &nbsp; / &nbsp; Checkout</span></div></header><main>'+
'<p class="kicker">END-TO-END VERIFICATION &nbsp; · &nbsp; '+esc(offline.ended.substring(0,10))+' UTC</p><div class="title"><h1>Checkout recovery</h1><strong class="'+(failed.length?'fail':'pass')+'">'+pass+' / '+checks.length+' checks passed</strong></div>'+
'<p>The incident starts with a 503 on checkout. The gateway still probes a retired readiness endpoint. The release target is an isolated simulator on this PC.</p>'+
'<div class="tiles">'+groups.map(([group,items])=>'<button data-group="'+group+'"><b>'+items.filter(t=>t.status==='PASS').length+'<small> / '+items.length+'</small></b>'+group+'</button>').join('')+'</div>'+
'<section><h2>Evidence from the Gemini run</h2>'+
(live?'<p>'+esc(live.model)+' &nbsp; · &nbsp; '+esc(live.ended)+' &nbsp; · &nbsp; Spring AI and PostgreSQL</p>':'<p>Live mode was not run.</p>')+
(matched?'<div class="steps"><div><small>01 &nbsp; Baseline</small><b>503 on /checkout</b>readiness=/obsolete</div><div><small>02 &nbsp; Reviewed change</small><b>200 on checkout and control</b>readiness=/readyz</div><div><small>03 &nbsp; Local promotion</small><b>Artifact digests match</b>Separate release reviewer</div></div><code>'+esc(token)+'</code>':'')+
'<p>No external repository writes, production deployments or cloud resource changes. Browser evidence uses the deterministic local model. The Gemini run uses a separate database and automated role accounts.</p></section>'+
'<h2>Browser evidence</h2><p>These images show a Chromium run using the local response fixture through the Gemini adapter. Use the images to inspect the role-specific screens.</p><div class="shots">'+pictures.map((n,i)=>'<a href="'+n+'.png"><img alt="" src="'+n+'.png">'+captions[i]+'</a>').join('')+'</div>'+
'<div class="title"><h2>Test results</h2><span id="count"></span></div>'+
'<div class="filters"><button data-group="All" class="on">All</button>'+groups.map(([g])=>'<button data-group="'+g+'">'+g+'</button>').join('')+'<input id="query" aria-label="Search checks" placeholder="Search checks"></div><section class="rows">'+
checks.map(t=>'<article data-suite="'+esc(t.group)+'"><strong class="'+t.status.toLowerCase()+'">'+esc(t.status)+'</strong><div><small>'+esc(t.group)+'</small><b>'+esc(t.name)+'</b>'+(t.detail?'<p>'+esc(t.detail)+'</p>':'')+'</div><time>'+Number(t.ms/1000).toFixed(2)+' s</time></article>').join('')+
'</section><footer><a href="junit.xml">JUnit XML</a> &nbsp; / &nbsp; <a href="offline.json">Local evidence</a>'+(live?' &nbsp; / &nbsp; <a href="gemini.json">Gemini evidence</a>':'')+'</footer></main>'+
'<script>let suite="All";const q=document.querySelector("#query"), buttons=document.querySelectorAll("[data-group]");function filter(){let n=0;for(const a of document.querySelectorAll("article")){a.hidden=!(suite==="All"||a.dataset.suite===suite)||!a.textContent.toLowerCase().includes(q.value.toLowerCase());if(!a.hidden)n++}for(const b of buttons)b.classList.toggle("on",b.dataset.group===suite);document.querySelector("#count").textContent=n+" checks"}for(const b of buttons)b.onclick=()=>{suite=b.dataset.group;filter();if(b.closest(".tiles"))q.scrollIntoView({block:"center"})};q.oninput=filter;filter()</script></body></html>'
writeFileSync(out+'index.html',html)
console.log(JSON.stringify({checks:checks.length,pass,failed:failed.length,suites:groups.map(([g,c])=>[g,c.length]),pictures:pictures.length}))
if(failed.length)process.exitCode=1
