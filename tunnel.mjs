import {spawn} from 'node:child_process'

export function startTunnel(port,{onUrl,onFailure,protocol='http2',log=chunk=>process.stderr.write(chunk),spawnProcess=spawn}={}){
  if(!Number.isInteger(port)||port<1||port>65535)throw Error('Invalid web port')
  const child=spawnProcess('cloudflared',['tunnel','--no-autoupdate','--protocol',protocol,'--edge-ip-version','4','--url','http://127.0.0.1:'+port],{
    stdio:['ignore','pipe','pipe']
  })
  let buffer='',announced=false
  const read=chunk=>{
    log(chunk)
    buffer=(buffer+chunk.toString()).slice(-8192)
    const url=buffer.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com\b/i)?.[0]
    if(url&&!announced){announced=true;onUrl?.(url)}
  }
  child.stdout.on('data',read)
  child.stderr.on('data',read)
  child.once('error',onFailure??(()=>{}))
  return child
}
