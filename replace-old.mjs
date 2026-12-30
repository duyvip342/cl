import {readFile,stat} from 'node:fs/promises'
import {join,resolve,sep} from 'node:path'
import {homedir} from 'node:os'
import {setTimeout as sleep} from 'node:timers/promises'
const lock=join(resolve(process.env.PS99_DIR||join(homedir(),'.ps99-dashboard')),'launcher.lock')
try{
  const pid=Number(await readFile(lock,'utf8'))
  if(!Number.isSafeInteger(pid)||pid<1)throw Error('Lock khong hop le')
  try{process.kill(pid,0)}catch(e){if(e.code==='ESRCH')process.exit(0);throw e}
  const cache=resolve(process.env.PS99_CACHE)
  const args=(await readFile('/proc/'+pid+'/cmdline','utf8')).split('\0')
  if(!args.some(arg=>arg.startsWith(cache+sep+'release.')&&arg.endsWith('/app/run.mjs')))throw Error('Khong xac minh duoc phien cu; khong tu dung tien trinh khac')
  console.log('Dang dung ban dashboard cu de thay bang ban moi...')
  process.kill(pid,'SIGTERM')
  for(let i=0;i<80;i++){
    if(!(await stat(lock).catch(()=>null)))process.exit(0)
    await sleep(100)
  }
  throw Error('Phien cu chua dung; hay go a trong phien cu')
}catch(e){if(e.code!=='ENOENT'){console.error(e.message);process.exitCode=1}}
