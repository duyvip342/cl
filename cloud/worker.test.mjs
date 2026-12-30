import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import worker,{Dashboard} from './worker.mjs'
test('hosted worker auth, SQLite persistence, partial reports, stale protection and cleanup',async t=>{
  const now=Date.now()
  t.mock.method(Date,'now',()=>now)
  const db=new DatabaseSync(':memory:')
  const ctx={storage:{sql:{exec:(query,...args)=>{
    const q=db.prepare(query)
    if(query.startsWith('SELECT'))return q.all(...args)
    q.run(...args);return []
  }}},waitUntil:()=>{}}
  const make=()=>{const d=new Dashboard(ctx);d.enrich={apply:v=>v,refresh:async()=>{}};return d}
  let dashboard=make()
  const env={DASH_PASSWORD:'fixture-password',REPORT_TOKEN:'fixture-token',ASSETS:{fetch:async()=>new Response('<html>fixture</html>')},DASHBOARD:{idFromName:n=>n,get:()=>({fetch:req=>dashboard.fetch(req)})}}
  const auth='Basic '+btoa('admin:fixture-password')
  const send=(path,options={})=>worker.fetch(new Request('https://fixture.invalid'+path,options),env)
  const post=value=>send('/api/report',{method:'POST',headers:{authorization:'Bearer fixture-token','content-type':'application/json'},body:JSON.stringify(value)})
  assert.equal((await send('/')).status,401)
  assert.equal((await send('/api/state')).status,401)
  assert.equal((await send('/',{headers:{authorization:auth}})).status,200)
  assert.equal((await post({user:'../invalid'})).status,400)
  const packet={user:'Alpha',sentAt:Date.now()-1000,groups:{Pet:[{name:'Huge Cat',qty:2}],Potion:[{name:'Coins',level:2,qty:4}]}}
  assert.equal((await post(packet)).status,200)
  assert.equal((await post(packet)).status,409)
  assert.equal((await post({user:'alpha',stats:{Diamonds:123}})).status,200)
  dashboard=make()
  const response=await send('/api/state',{headers:{authorization:auth}})
  const rows=await response.json()
  assert.equal(rows[0].stats.Diamonds,123)
  assert.equal(rows[0].items.length,2)
  assert.equal(rows[0].items[0].size,'Huge')
  assert.equal((await send('/api/state',{headers:{authorization:auth,'if-none-match':response.headers.get('etag')}})).status,304)
  assert.equal((await send('/api/accounts/alpha',{method:'DELETE',headers:{authorization:auth}})).status,200)
  assert.deepEqual(await (await send('/api/state',{headers:{authorization:auth}})).json(),[])
  assert.equal((await post({user:'Alpha',sentAt:now-2000,groups:{Pet:[{name:'Huge Dog',qty:1}]}})).status,200)
  const revived=await (await send('/api/state',{headers:{authorization:auth}})).json()
  assert.equal(revived.length,1)
  assert.equal(revived[0].items.length,1)
  assert.equal(revived[0].items[0].name,'Dog')
  assert.equal(revived[0].items[0].size,'Huge')
  assert.equal(revived[0].stats,undefined)
  assert.equal(revived[0].hugePerHour,undefined)
  db.close()
})
