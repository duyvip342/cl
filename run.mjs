import {spawn} from 'node:child_process'
import {startTunnel} from './tunnel.mjs'
import {nodeCommand} from './node-runtime.mjs'
import {createInterface} from 'node:readline'
import {mkdirSync,openSync,closeSync,readFileSync,writeFileSync,unlinkSync} from 'node:fs'
import {homedir} from 'node:os'
import {resolve,join} from 'node:path'
import {fileURLToPath} from 'node:url'

const dir=resolve(process.env.PS99_DIR||join(homedir(),'.ps99-dashboard'))
mkdirSync(dir,{recursive:true,mode:0o700})
const lock=join(dir,'launcher.lock')
let owned=false,child,rl,timer,stopping=false,tunnel,bootTimer
const active=new Set()
let result=0
try{
  try{closeSync(openSync(lock,'wx',0o600));owned=true}
  catch(e){
    if(e.code!=='EEXIST')throw e
    const pid=Number(readFileSync(lock,'utf8'))
    if(!Number.isSafeInteger(pid)||pid<=0)throw Error('Lock chua hop le; kiem tra tien trinh truoc khi xoa launcher.lock.')
    try{process.kill(pid,0);throw Error('Dashboard dang chay. Go a trong Termux cu de dung truoc.')}
    catch(err){if(err.code!=='ESRCH')throw err}
    unlinkSync(lock)
    closeSync(openSync(lock,'wx',0o600));owned=true
  }
  writeFileSync(lock,String(process.pid),{mode:0o600})
  const release=()=>{if(owned){owned=false;try{unlinkSync(lock)}catch{}}}
  process.on('exit',release)
  const finish=()=>{
    if(active.size)return
    clearTimeout(timer);clearTimeout(bootTimer)
    stopping=true;rl?.close();release();process.exitCode=result
  }
  const stop=(code=0)=>{
    if(stopping)return
    stopping=true;result=code
    clearTimeout(bootTimer)
    console.log('\nDang dung web va tunnel; du lieu acc duoc giu nguyen.')
    rl?.close()
    for(const p of active)p.kill('SIGTERM')
    timer=setTimeout(()=>{for(const p of active)p.kill('SIGKILL')},4000)
    timer.unref()
    finish()
  }
  const watch=p=>{
    active.add(p)
    p.once('error',e=>{console.error(e.message);stop(1)})
    p.once('close',code=>{
      active.delete(p)
      if(!stopping){console.error('Web hoac tunnel da dung, hay xem loi ben tren.');stop(code||1)}
      finish()
    })
    return p
  }
  process.on('SIGINT',()=>stop())
  process.on('SIGTERM',()=>stop())
  child=watch(spawn(nodeCommand(),[fileURLToPath(new URL('./server.js',import.meta.url))],{
    env:{...process.env,PS99_DIR:dir},stdio:['ignore','pipe','inherit']
  }))
  let serverOutput=''
  child.stdout.on('data',chunk=>{
    process.stdout.write(chunk)
    if(stopping||tunnel||process.env.PS99_TUNNEL!=='1')return
    serverOutput=(serverOutput+chunk.toString()).slice(-4096)
    const port=Number(serverOutput.match(/Dashboard http:\/\/127\.0\.0\.1:(\d+)/)?.[1])
    if(!port)return
    console.log('Dang tao link HTTPS; vui long doi...')
    try{
      tunnel=watch(startTunnel(port,{
        onUrl:url=>{clearTimeout(bootTimer);console.log('\nLINK WEB MO TREN MAY KHAC: '+url+'\nDang nhap: admin (dung password trong credentials.json).\n')},
        onFailure:()=>stop(1)
      }))
      bootTimer=setTimeout(()=>{console.error('Khong tao duoc link trong 90 giay. Hay kiem tra mang va chay lai.');stop(1)},90000)
      bootTimer.unref()
    }catch(e){console.error(e.message);stop(1)}
  })
  rl=createInterface({input:process.stdin,terminal:false})
  rl.on('line',line=>{if(line.trim().toLowerCase()==='a')stop()})
  rl.on('close',()=>{process.stdin.destroy();if(!stopping)stop()})
  console.log('Go a roi Enter de dung. Ctrl+C cung dung. Chay lai lenh de cap nhat source.')
}catch(e){console.error(e.message);process.exitCode=1;if(owned)try{unlinkSync(lock)}catch{}}

