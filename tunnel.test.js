import test from 'node:test'
import assert from 'node:assert/strict'
import {EventEmitter} from 'node:events'
import {startTunnel} from './tunnel.mjs'

test('tunnel uses actual server port; split URL is announced once; errors forwarded',()=>{
  const p=new EventEmitter();p.stdout=new EventEmitter();p.stderr=new EventEmitter()
  let found=[],failed=0,args
  const child=startTunnel(31415,{
    spawnProcess:(cmd,argv)=>{assert.equal(cmd,'cloudflared');args=argv;return p},
    onUrl:url=>found.push(url),onFailure:()=>failed++,log:()=>{}
  })
  assert.equal(child,p)
  assert.ok(args.includes('http://127.0.0.1:31415'))
  assert.ok(args.includes('http2'))
  p.stderr.emit('data',Buffer.from('https://hello-test.trycloud'))
  p.stderr.emit('data',Buffer.from('flare.com |\n'))
  p.stdout.emit('data',Buffer.from('https://hello-test.trycloudflare.com'))
  assert.deepEqual(found,['https://hello-test.trycloudflare.com'])
  p.emit('error',Error('fixture'));assert.equal(failed,1)
  assert.throws(()=>startTunnel(0))
})
