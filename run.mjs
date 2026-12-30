import {spawn} from 'node:child_process'
import {createInterface} from 'node:readline'
import {mkdirSync,openSync,closeSync,readFileSync,writeFileSync,unlinkSync} from 'node:fs'
import {homedir} from 'node:os'
import {resolve,join} from 'node:path'
import {fileURLToPath} from 'node:url'

const dir=resolve(process.env.PS99_DIR||join(homedir(),'.ps99-dashboard'))
mkdirSync(dir,{recursive:true,mode:0o700})
const lock=join(dir,'launcher.lock')
let owned=false,child,rl,timer,stopping=false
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
  child=spawn(process.execPath,[fileURLToPath(new URL('./server.js',import.meta.url))],{
    env:{...process.env,PS99_DIR:dir},stdio:['ignore','inherit','inherit']
  })
  const stop=()=>{
    if(stopping)return
    stopping=true
    console.log('\nDang dung dashboard; du lieu acc duoc giu nguyen.')
    rl?.close()
    child.kill('SIGTERM')
    timer=setTimeout(()=>child.kill('SIGKILL'),4000)
    timer.unref()
  }
  process.on('SIGINT',stop)
  process.on('SIGTERM',stop)
  child.on('error',e=>{console.error(e.message);process.exitCode=1;rl?.close()})
  child.on('exit',(code)=>{
    const requested=stopping
    stopping=true;clearTimeout(timer);rl?.close();release()
    process.exitCode=code??(requested?0:1)
  })
  rl=createInterface({input:process.stdin,terminal:false})
  rl.on('line',line=>{if(line.trim().toLowerCase()==='a')stop()})
  rl.on('close',()=>{process.stdin.destroy();if(!stopping)stop()})
  console.log('Go a roi Enter de dung. Ctrl+C cung dung. Chay lai lenh de cap nhat source.')
}catch(e){console.error(e.message);process.exitCode=1;if(owned)try{unlinkSync(lock)}catch{}}

