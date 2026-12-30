import {spawn} from 'node:child_process'
import {publicLink} from './public-link.mjs'
import {randomUUID} from 'node:crypto'
import {nodeCommand} from './node-runtime.mjs'
import {prepareUpdate} from './auto-update.mjs'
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
const instance=randomUUID()
let tunnelClosed=true
let updateTimer,statusTimer,serverTimer,checking=false,serverReady=false,updateRequest=false,publicUrl=''
const updates=new AbortController()
const app=fileURLToPath(new URL('.',import.meta.url))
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
    if(active.size||!tunnelClosed)return
    clearTimeout(timer);clearTimeout(bootTimer)
    stopping=true;rl?.close();release();process.exitCode=result
  }
  const stop=(code=0)=>{
    if(stopping)return
    stopping=true;result=code
    clearInterval(updateTimer)
    clearInterval(statusTimer)
    clearTimeout(serverTimer)
    if(code!==75)updates.abort()
    clearTimeout(bootTimer)
    console.log(code===75?'\nDang doi source moi...':'\nDang dung web va tunnel; du lieu acc duoc giu nguyen.')
    rl?.close()
    if(tunnel)tunnel.stop().then(()=>{tunnelClosed=true;finish()}).catch(e=>{console.error(e.message);tunnelClosed=true;finish()})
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
    env:{...process.env,PS99_DIR:dir,PS99_INSTANCE:instance},stdio:['ignore','pipe','inherit']
  }))
  serverTimer=setTimeout(()=>{console.error('Web khong khoi dong trong 20 giay.');stop(1)},20000)
  let serverOutput=''
  child.stdout.on('data',chunk=>{
    process.stdout.write(chunk)
    if(stopping)return
    serverOutput=(serverOutput+chunk.toString()).slice(-4096)
    const port=Number(serverOutput.match(/Dashboard http:\/\/127\.0\.0\.1:(\d+)/)?.[1])
    if(!port)return
    if(!serverReady){
      serverReady=true
      clearTimeout(serverTimer)
      try{unlinkSync(fileURLToPath(new URL('./.git/ps99-previous',import.meta.url)))}catch{}
      console.log('WEB DANG CHAY. Khong can go them lenh. Go a roi Enter de dung.')
      statusTimer=setInterval(()=>console.log('\nWEB VAN DANG CHAY | '+(publicUrl||'Dang cho link HTTPS')+' | a + Enter: dung'),30000)
      if(process.env.PS99_AUTO_UPDATE==='1'){
        console.log('TU CAP NHAT: kiem tra GitHub moi 60 giay; du lieu acc giu nguyen.')
        updateTimer=setInterval(async()=>{
          if(checking||stopping)return
          checking=true
          let candidate
          try{
            candidate=await prepareUpdate(app,process.env.PS99_BRANCH||'main',updates.signal)
            if(!candidate||stopping)return
            console.log('Da kiem tra source moi '+candidate.next.slice(0,7)+'. Dang cap nhat...')
            updateRequest=true
            const closed=[...active].map(p=>new Promise(resolve=>p.once('close',resolve)))
            if(tunnel)closed.push(tunnel.done)
            stop(75)
            await Promise.all(closed)
            await candidate.apply()
          }catch(e){
            if(updateRequest){result=1;process.exitCode=1}
            if(!updates.signal.aborted)console.error('Cap nhat chua thanh cong; thu lai sau. '+e.message.split('\n')[0])
          }finally{await candidate?.dispose();checking=false}
        },60000)
      }
    }
    if(tunnel||process.env.PS99_TUNNEL!=='1')return
    console.log('Web local da chay. Dang kiem tra link tu ben ngoai, chua can mo trinh duyet...')
    tunnelClosed=false
    tunnel=publicLink(port,instance,{
      onReady:url=>{publicUrl=url;console.log('\n========== WEB DA SAN SANG ==========\n'+url+'\nDa kiem tra HTTPS thanh cong. Dang nhap bang admin.\nl + Enter: hien lai link | a + Enter: dung\n')},
      onLost:()=>{publicUrl='';console.log('Link dang mat ket noi; dang tu phuc hoi...')}
    })
    tunnel.done.catch(e=>{console.error(e.message);stop(1)})

  })
  rl=createInterface({input:process.stdin,terminal:false})
  rl.on('line',line=>{
    const key=line.trim().toLowerCase()
    if(key==='a')stop()
    if(key==='l')console.log('\nLINK WEB:\n'+(publicUrl||'Dang cho Cloudflare tao link...')+'\n')
    if(key==='p'){
      try{console.log('\nUsername: admin\nPassword: '+JSON.parse(readFileSync(join(dir,'credentials.json'),'utf8')).password+'\nKhong chia se anh chua mat khau nay.\n')}
      catch{console.error('Chua doc duoc mat khau.')}
    }
  })
  rl.on('close',()=>{process.stdin.destroy();if(!stopping)stop()})
  console.log('a + Enter: dung | l + Enter: hien link | p + Enter: xem mat khau rieng')
}catch(e){console.error(e.message);process.exitCode=1;if(owned)try{unlinkSync(lock)}catch{}}

