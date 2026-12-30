import test from 'node:test'
import assert from 'node:assert/strict'
import {EventEmitter,once} from 'node:events'
import {mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {makeServer} from './server.js'
import {publicLink,probeHealth} from './public-link.mjs'

test('health confirms same server without exposing accounts; wrong instance rejected',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'ps99-health-'))
  const server=makeServer(dir,{online:false}).listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(()=>{server.close();rmSync(dir,{recursive:true,force:true})})
  const url='http://127.0.0.1:'+server.address().port
  const signal=new AbortController().signal
  await probeHealth(url,'standalone',signal)
  await assert.rejects(probeHealth(url,'wrong',signal))
  assert.equal((await fetch(url+'/api/state')).status,401)
  assert.deepEqual(Object.keys(await (await fetch(url+'/api/health')).json()).sort(),['instance','ok'])
})

test('unreachable candidate never published; retries alternate protocol; stop kills tunnel',async()=>{
  const protocols=[],published=[],children=[]
  let resolveReady
  const ready=new Promise(resolve=>{resolveReady=resolve})
  const control=publicLink(3000,'test',{
    timings:{poll:2,monitor:5,deadline:15,retry:2},onStatus:()=>{},
    spawnTunnel:(port,options)=>{
      protocols.push(options.protocol)
      const p=new EventEmitter();children.push(p)
      p.kill=()=>{p.killed=true;setImmediate(()=>p.emit('close',0))}
      const number=children.length
      setImmediate(()=>options.onUrl('https://candidate-'+number+'.trycloudflare.com'))
      return p
    },
    probe:async url=>{if(url.includes('candidate-1'))throw Error('DNS missing')},
    onReady:url=>{published.push(url);resolveReady()}
  })
  await ready
  await control.stop()
  assert.deepEqual(protocols,['http2','quic'])
  assert.deepEqual(published,['https://candidate-2.trycloudflare.com'])
  assert.ok(children.every(p=>p.killed))
})
