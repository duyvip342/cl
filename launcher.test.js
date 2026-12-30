import test from 'node:test'
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {mkdtempSync,readFileSync,existsSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {once} from 'node:events'
import {nodeCommand} from './node-runtime.mjs'

test('Android linker execPath is never reused as the Node interpreter',()=>{
  const linker='/apex/com.android.runtime/bin/linker64'
  assert.equal(nodeCommand({PS99_NODE_BIN:'/data/data/com.termux/files/usr/bin/node'},'android',linker),'/data/data/com.termux/files/usr/bin/node')
  assert.equal(nodeCommand({},'android',linker),'node')
  assert.equal(nodeCommand({},'linux',linker),'node')
  assert.equal(nodeCommand({},'linux','/system/bin/linker'),'node')
  assert.equal(nodeCommand({},'win32','C:\\Program Files\\nodejs\\node.exe'),'C:\\Program Files\\nodejs\\node.exe')
})

test('a stops server; restart keeps accounts and credentials; duplicate launch rejected',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'ps99-launch-test-'))
  const children=[]
  t.after(()=>{for(const p of children)if(p.exitCode===null)p.kill();rmSync(dir,{recursive:true,force:true})})
  async function launch(){
    const p=spawn(process.execPath,['run.mjs'],{env:{...process.env,PS99_NODE_BIN:process.execPath,PS99_TUNNEL:'0',PS99_DIR:dir,PS99_OFFLINE:'1',PORT:'0'},stdio:['pipe','pipe','pipe']})
    children.push(p)
    let output=''
    const ready=new Promise((resolve,reject)=>{
      p.stdout.on('data',chunk=>{output+=chunk;const m=output.match(/Dashboard http:\/\/127\.0\.0\.1:(\d+)/);if(m)resolve('http://127.0.0.1:'+m[1])})
      p.once('exit',code=>reject(Error('early exit '+code)))
      p.once('error',reject)
    })
    return {p,base:await ready}
  }
  let {p,base}=await launch()
  const creds=readFileSync(join(dir,'credentials.json'),'utf8')
  const {password,writeToken}=JSON.parse(creds)
  const auth='Basic '+Buffer.from('admin:'+password).toString('base64')
  assert.equal((await fetch(base+'/api/report',{method:'POST',headers:{authorization:'Bearer '+writeToken,'content-type':'application/json'},body:JSON.stringify({user:'PersistMe',stats:{Coins:123}})})).status,200)
  const duplicate=spawn(process.execPath,['run.mjs'],{env:{...process.env,PS99_DIR:dir},stdio:['pipe','pipe','pipe']})
  children.push(duplicate)
  assert.equal((await once(duplicate,'exit'))[0],1)
  async function stop(p){const exited=once(p,'exit');p.stdin.write('a\n');assert.equal((await exited)[0],0)}
  await stop(p)
  assert.equal(existsSync(join(dir,'launcher.lock')),false)
  await assert.rejects(fetch(base+'/api/state',{headers:{authorization:auth}}))
  ;({p,base}=await launch())
  assert.equal(readFileSync(join(dir,'credentials.json'),'utf8'),creds)
  const rows=await (await fetch(base+'/api/state',{headers:{authorization:auth}})).json()
  assert.equal(rows[0].stats.Coins,123)
  await stop(p)
})
