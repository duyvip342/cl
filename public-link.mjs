import {setTimeout as sleep} from 'node:timers/promises'
import {startTunnel} from './tunnel.mjs'

export async function probeHealth(url,instance,signal){
  const response=await fetch(url+'/api/health',{
    signal:AbortSignal.any([signal,AbortSignal.timeout(8000)]),redirect:'error',cache:'no-store'
  })
  if(response.status!==200)throw Error('HTTP '+response.status)
  const body=await response.json()
  if(body.ok!==true||body.instance!==instance)throw Error('Khong phai web cua phien nay')
}

// A printed hostname is only a candidate. Publish it after an HTTPS round trip
// reaches this exact local server. Keep retrying without stopping the server.
export function publicLink(port,instance,{
  spawnTunnel=startTunnel,probe=probeHealth,onReady=()=>{},onLost=()=>{},onStatus=console.log,
  timings={poll:5000,monitor:30000,deadline:90000,retry:5000}
}={}){
  const abort=new AbortController()
  const signal=abort.signal
  let child,ended=true
  const pause=ms=>sleep(ms,undefined,{signal})
  async function closeChild(){
    if(!child||ended)return
    const p=child
    await new Promise(resolve=>{
      let kill
      p.once('close',()=>{clearTimeout(kill);resolve()})
      p.kill('SIGTERM')
      kill=setTimeout(()=>p.kill('SIGKILL'),4000)
    })
  }
  const done=(async()=>{
    let attempt=0
    while(!signal.aborted){
      let url='',ready=false
      try{
        await probe('http://127.0.0.1:'+port,instance,signal)
        const protocol=attempt++%2===0?'http2':'quic'
        onStatus('Dang ket noi HTTPS, lan '+attempt+' ('+protocol+')...')
        ended=false
        child=spawnTunnel(port,{protocol,onUrl:value=>{url=value},onFailure:()=>{ended=true},log:()=>{}})
        child.on('error',()=>{ended=true})
        child.once('close',()=>{ended=true})
        const until=Date.now()+timings.deadline
        let misses=0
        while(!signal.aborted&&!ended){
          if(url){
            try{
              await probe(url,instance,signal)
              misses=0
              if(!ready){ready=true;onReady(url)}
            }catch(e){
              if(signal.aborted)throw e
              if(ready&&++misses>=3){onLost();ready=false;throw Error('Link mat ket noi')}
            }
          }
          if(!ready&&Date.now()>until)throw Error('Chua truy cap duoc link HTTPS')
          await pause(ready?timings.monitor:timings.poll)
        }
        if(!signal.aborted)throw Error('Tunnel da ngat')
      }catch(e){
        if(!signal.aborted)onStatus('HTTPS chua san sang; tu thu lai. '+e.message.split('\n')[0])
      }finally{
        if(ready)onLost()
        await closeChild()
      }
      if(!signal.aborted)await pause(timings.retry).catch(()=>{})
    }
  })()
  return {done,stop:async()=>{abort.abort();await done}}
}
