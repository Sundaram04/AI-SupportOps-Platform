import {createServer} from 'node:https'
import {readFileSync} from 'node:fs'
import {lab,diff,description} from './fixtures/gateway.mjs'
import assert from 'node:assert/strict'

export async function openLab({pfx,passphrase,token,live,project}){
 const state=lab()
 state.modelCalls=[]
 const server=createServer({pfx:readFileSync(pfx),passphrase},async(req,res)=>{
  const reply=(json,status=200)=>{const encoded=JSON.stringify(json);res.writeHead(status,{'content-type':'application/json; charset=utf-8','content-length':Buffer.byteLength(encoded)});res.end(encoded)}
  try{
    let data=''
    for await(const chunk of req){data+=chunk;if(data.length>150000)throw Error('Unexpected body')}
    const body=data?JSON.parse(data):{}
    if(!live && req.url.includes(':generateContent')){
      const prompt=body.contents.map(c=>c.parts.map(p=>p.text).join('')).join('')
      state.modelCalls.push({kind:prompt.includes('"request":"Advice"')?'Advice':'Change'})
      const n=(prompt.match(/"kind":"Change"/g)||[]).length
      const action=prompt.includes('"request":"Advice"')?'Check the issue in a second browser with a small sample.':
        n?'Select the previously verified routing profile for this workload.':'Update the missing readiness endpoint in the gateway configuration.'
      const proposal=n&&!prompt.includes('duplicate patch fixture')?'--- a/config/route.properties\n+++ b/config/route.properties\n@@ -1 +1 @@\n-profile=experimental\n+profile=verified':diff
      const candidate={action,hypothesis:'The readiness endpoint is stale.',diff:proposal,test:'Check checkout and health endpoints',risk:'Test clients can see intermittent errors',rollback:'Restore the previous configuration'}
      return reply({modelVersion:'gemini-3.5-flash-lite',responseId:'fixture-001',candidates:[{index:0,finishReason:'STOP',content:{role:'model',parts:[{text:prompt.includes('invalid output fixture')?'not-json':JSON.stringify(candidate)}]}}],usageMetadata:{promptTokenCount:99,candidatesTokenCount:51,totalTokenCount:150}})
    }
    if(req.headers.authorization!=='Bearer '+token)return reply({},403)
    if(req.method==='GET'&&req.url.startsWith('/runs/')){
      const job=state.pending.get(req.url.slice(6))
      if(!job)return reply({},404)
      state.calls++
      return reply(job)
    }
    assert.equal(body.project,state.project||project)
    if(req.url==='/observe'&&req.method==='POST')return reply({observedAt:Date.now(),release:state.release||'r18',summary:description})
    if(req.url==='/run'&&req.method==='POST'){
      assert.equal(body.service,'Checkout gateway')
      return reply(state.run(body))
    }
    return reply({},404)
  }catch(e){state.error='Rejected fixture operation at '+(e.stack?.split('\n').find(l=>l.includes('gateway.mjs:'))?.trim()||'lab validation');reply({},422)}
 })
 await new Promise((ok,no)=>server.once('error',no).listen(0,'127.0.0.1',ok))
 state.url='https://127.0.0.1:'+server.address().port
 state.close=()=>{server.closeAllConnections();server.close()}
 return state
}
