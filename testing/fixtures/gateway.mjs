import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'

// Deliberately small regression target. Nothing submitted to the model is executed as code.
export const source = readFileSync(new URL('./config/gateway.properties',import.meta.url),'utf8').trim()
export const description = 'Synthetic checkout: /checkout returns 503 on release r18. GET /readyz responds HTTP 200, GET /obsolete responds 404. File config/gateway.properties contains exactly one line, readiness=/obsolete. Our verified r17 setting was readiness=/readyz. For a change, use a unified diff of this single line with hunk header @@ -1 +1 @@. Only a support engineer can change this file. A requester can check a second browser or run a small test order.'
export const digestOf = text=>'sha256:'+createHash('sha256').update(text).digest('hex')
export const diff = '--- a/config/gateway.properties\n+++ b/config/gateway.properties\n@@ -1 +1 @@\n-readiness=/obsolete\n+readiness=/readyz'
export function response(config,route){
  if(route==='/health'||route==='/readyz')return 200
  if(route==='/checkout')return config==='readiness=/readyz'?200:503
  return 404
}
function checkPatch(input){
  // File names, hunk size and both property values must be exactly those of the synthetic fixture.
  const rows=input.trim().split(/\r?\n/).filter(l=>l.trim())
  if(rows[0]==='diff --git a/config/gateway.properties b/config/gateway.properties')rows.shift()
  assert.equal(rows.length,5)
  assert.match(rows[0],/^--- (?:a\/)?config\/gateway\.properties$/)
  assert.match(rows[1],/^\+\+\+ (?:b\/)?config\/gateway\.properties$/)
  assert.match(rows[2],/^@@ -1(?:,1)? \+1(?:,1)? @@$/)
  assert.equal(rows[3],'-'+source)
  assert.equal(rows[4],'+readiness=/readyz')
  return rows[4].slice(1)
}

export function lab(){
  const artifacts=new Map(), events=[], pending=new Map()
  let deployed=source
  return {
    events, pending, mode:'pass', calls:0, get deployed(){return deployed},
    run(payload){
      const {job:j,candidate:a,verifiedBy}=payload
      assert.equal(j.attempt,a.number)
      assert.equal(j.base,'r18')
      assert.equal(a.devApprover,'qa.tester')
      assert.ok(!events.find(x=>x.id===j.id),'Duplicate dispatch')
      let artifact=j.artifact, state='Passed',detail
      if(j.stage==='DEV'){
        assert.equal(j.actor,'qa.tester')
        const patched=checkPatch(a.diff)
        assert.equal(response(source,'/checkout'),503)
        assert.equal(response(patched,'/checkout'),200)
        assert.equal(response(patched,'/health'),200)
        artifact=digestOf(patched)
        artifacts.set(artifact,patched)
        detail='Reproduced 503 on the baseline. Patched checkout and the independent control returned 200.'
        if(this.mode==='dev-failure'){state='Failed'; detail='Synthetic control failure'}
      }else{
        assert.equal(verifiedBy,'qa.tester')
        assert.equal(a.prodApprover,'qa.release')
        assert.equal(j.actor,'qa.release')
        assert.ok(artifacts.has(artifact))
        assert.equal(a.digest,artifact)
        if(j.stage==='Production'){
          deployed=artifacts.get(artifact)
          detail='Local release simulator confirmed the same artifact and checkout returned 200.'
          if(this.mode==='canary-failure'){state='Failed';detail='Simulated canary threshold exceeded.'}
        }else{
          assert.equal(j.stage,'Rollback')
          deployed=source
          detail='Restored the exact previous configuration. Operator review required.'
        }
      }
      const result={runId:j.id,artifact,detail,state,verified:state==='Passed'}
      events.push({id:j.id,stage:j.stage,state,ticket:payload.ticket,artifact})
      if(this.mode==='bad-id')return {...result,runId:'different-job'}
      if(this.mode==='async' && j.stage==='DEV'){
        pending.set(j.id,result)
        return {runId:j.id,state:'Running'}
      }
      return result
    }
  }
}
