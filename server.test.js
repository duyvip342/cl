import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,readdirSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {once} from 'node:events'
import {makeServer} from './server.js'
import {createStore} from './store.js'
import {createEnricher} from './enrich.js'
import {loadProfiles,inventory,stacks} from './catalog.js'
import {getRanks} from './metrics.js'

function temp(t){
  const dir=mkdtempSync(join(tmpdir(),'ps99-test-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  return dir
}
test('HTTP permissions, full reports, partial updates, persistence and dashboard totals',async t=>{
  const dir=temp(t)
  const server=makeServer(dir,{online:false}).listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(()=>server.close())
  const base='http://127.0.0.1:'+server.address().port
  const {password,writeToken}=JSON.parse(readFileSync(join(dir,'credentials.json')))
  const auth='Basic '+Buffer.from('admin:'+password).toString('base64')
  const get=(path,extra={})=>fetch(base+path,{headers:{authorization:auth,...extra}})
  const post=(data,authorization='Bearer '+writeToken)=>fetch(base+'/api/report',{
    method:'POST',headers:{authorization,'content-type':'application/json'},body:JSON.stringify(data)
  })
  assert.equal((await fetch(base+'/api/state')).status,401)
  assert.equal((await get('/credentials.json')).status,404)
  assert.equal((await get('/server.js')).status,404)
  assert.equal((await get('/')).status,200)
  assert.equal((await post({},auth)).status,401)
  assert.equal((await post({user:'../escape'})).status,400)
  const report={user:'Alpha',sentAt:Date.now()-1000,items:[{class:'Huge',name:'Cat',qty:2,rap:3}],hugeTotal:5}
  assert.equal((await post(report)).status,200)
  assert.equal((await post(report)).status,409)
  assert.equal((await post({user:'alpha',items:null})).status,400)
  assert.equal((await post({user:'alpha',groups:{Potion:[{name:'Coins',level:1,qty:6}]},hugeTotal:7,stats:{Coins:3}})).status,200)
  assert.equal((await post({...report,user:'Beta'})).status,200)
  const response=await get('/api/state')
  const rows=await response.json()
  assert.equal(rows.length,2)
  assert.equal(rows[0].hugePerHour,2)
  assert.equal(rows[0].stats.Coins,3)
  loadProfiles(rows)
  assert.equal(stacks(inventory[0])[0].qty,4)
  assert.equal(inventory[2][0].qty,6)
  assert.deepEqual(getRanks().rap.map(a=>a.value),[6,6])
  assert.equal((await get('/api/state',{'If-None-Match':response.headers.get('etag')})).status,304)
  const data=join(dir,'accounts')
  assert.deepEqual(readdirSync(data).sort(),['alpha.json','beta.json'])
  const store=createStore(data)
  assert.equal(store.list().find(a=>a.name==='Alpha').items.length,2)
  assert.equal(store.list(Date.now()+3601000)[0].hugePerHour,0)
  assert.equal((await fetch(base+'/api/accounts/Alpha',{method:'DELETE'})).status,401)
  assert.equal((await fetch(base+'/api/accounts/Alpha',{method:'DELETE',headers:{authorization:auth}})).status,200)
  assert.deepEqual(readdirSync(data),['beta.json'])
  assert.equal((await post({user:'Alpha',sentAt:report.sentAt-1000,groups:{Pet:[{name:'Huge Dog',qty:1}]}})).status,200)
  const revived=(await (await get('/api/state')).json()).find(a=>a.name==='Alpha')
  assert.equal(revived.items.length,1)
  assert.equal(revived.stats,undefined)
})
test('100 accounts, repeated updates and group clearing',t=>{
  const store=createStore(temp(t)),now=Date.now()
  for(let i=0;i<100;i++){
    store.save({user:'u'+i,groups:{Item:[{name:'Key',qty:10}],Pet:[{name:'Huge Cat'}]}},now)
    store.save({user:'u'+i,groups:{Item:[]}},now+1)
  }
  assert.equal(store.list().length,100)
  assert.ok(store.list().every(a=>a.items.length===1&&a.items[0].size==='Huge'))
})
test('public name, avatar, item icon and RAP mapping without live credentials',async t=>{
  const img='https://tr.rbxcdn.com/example'
  const api=async url=>{
    if(url.includes('usernames'))return [{requestedUsername:'Alpha',id:1}]
    if(url.includes('avatar'))return [{targetId:1,imageUrl:img}]
    if(url.includes('assets?'))return [{targetId:123,imageUrl:img}]
    if(url.endsWith('/rap'))return [{category:'Pet',configData:{id:'Huge Cat'},value:100}]
    return [{configName:'Huge Cat',configData:{thumbnail:'rbxassetid://123'}}]
  }
  const enrich=createEnricher(temp(t),()=>{},api)
  const rows=[{name:'Alpha',items:[{type:'Pet',size:'Huge',variant:'Normal',name:'Cat'}]}]
  await enrich.refresh(rows)
  const [account]=enrich.apply(rows)
  assert.equal(account.avatar,img)
  assert.equal(account.items[0].src,img)
  assert.equal(account.items[0].rap,100)
})
