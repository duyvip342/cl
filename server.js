import {gzipSync} from 'node:zlib'
import {createServer} from 'node:http'
import {randomBytes,timingSafeEqual} from 'node:crypto'
import {readFileSync,writeFileSync,mkdirSync,existsSync,createReadStream,statSync} from 'node:fs'
import {join,extname,resolve} from 'node:path'
import {homedir} from 'node:os'
import {fileURLToPath} from 'node:url'
import {createStore,requireValid} from './store.js'
import {createEnricher} from './enrich.js'

const site=fileURLToPath(new URL('./site/',import.meta.url))
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2','.woff':'font/woff'}
const token=()=>randomBytes(24).toString('hex')
function same(actual='',expected){
  const a=Buffer.from(actual),b=Buffer.from(expected)
  return a.length===b.length&&timingSafeEqual(a,b)
}
function credentials(dir){
  mkdirSync(dir,{mode:0o700,recursive:true})
  const path=join(dir,'credentials.json')
  if(!existsSync(path))writeFileSync(path,JSON.stringify({password:token(),writeToken:token()},null,2),{flag:'wx',mode:0o600})
  const result=JSON.parse(readFileSync(path,'utf8'))
  if(![result.password,result.writeToken].every(v=>typeof v==='string'&&v.length>=16)||result.password===result.writeToken)throw Error('Invalid credentials')
  return result
}
async function readBody(req){
  requireValid(/^application\/json\b/i.test(req.headers['content-type']||''),'Expected application/json',415)
  const chunks=[]
  let length=0
  for await(const part of req){
    length+=part.length
    requireValid(length<=2*1024*1024,'Maximum body size is 2 MiB',413)
    chunks.push(part)
  }
  try{return JSON.parse(Buffer.concat(chunks).toString())}catch{requireValid(false,'Invalid JSON')}
}
export function makeServer(dir,{online=true}={}){
  const {password,writeToken}=credentials(dir)
  const view='Basic '+Buffer.from('admin:'+password).toString('base64')
  const store=createStore(join(dir,'accounts'))
  let cached,compressed,etag,expires=0
  const invalidate=()=>{expires=0}
  const enrich=createEnricher(site,invalidate)
  function refresh(){
    if(online)void enrich.refresh(store.list()).catch(()=>console.warn('Metadata refresh failed'))
  }
  const timer=setInterval(refresh,10000)
  timer.unref()
  refresh()
  const server=createServer(async(req,res)=>{
    res.setHeader('Cache-Control','private, no-store')
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('Referrer-Policy','no-referrer')
    res.setHeader('Content-Security-Policy',"default-src 'self'; img-src 'self' data: https://*.rbxcdn.com; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'")
    const reply=(code,data)=>{
      res.writeHead(code,{'Content-Type':'application/json; charset=utf-8'})
      res.end(JSON.stringify(data))
    }
    try{
      const path=req.url.split('?')[0]
      if(path==='/api/health'&&req.method==='GET')return reply(200,{ok:true,instance:process.env.PS99_INSTANCE||'standalone'})
      if(path==='/api/report'){
        requireValid(req.method==='POST','POST only',405)
        requireValid(same(req.headers.authorization,'Bearer '+writeToken),'Invalid write token',401)
        const receivedAt=store.save(await readBody(req))
        invalidate()
        reply(200,{ok:true,receivedAt})
        return
      }
      if(!same(req.headers.authorization,view)){
        res.setHeader('WWW-Authenticate','Basic realm="Inventory"')
        return reply(401,{error:'Login required'})
      }
      if(path.startsWith('/api/accounts/')&&req.method==='DELETE'){
        store.remove(decodeURIComponent(path.slice('/api/accounts/'.length)))
        invalidate();reply(200,{ok:true});return
      }
      requireValid(req.method==='GET','GET only',405)
      if(path==='/api/state'){
        if(Date.now()>=expires){
          cached=JSON.stringify(enrich.apply(store.list()))
          compressed=null
          etag='"'+token()+'"'
          expires=Date.now()+60000
        }
        res.setHeader('ETag',etag)
        if(req.headers['if-none-match']===etag){res.writeHead(304);res.end();return}
        if(/\bgzip\b/.test(req.headers['accept-encoding']||'')){
          compressed??=gzipSync(cached,{level:1})
          res.setHeader('Content-Encoding','gzip')
        }
        res.writeHead(200,{'Content-Type':'application/json; charset=utf-8'})
        res.end(res.hasHeader('Content-Encoding')?compressed:cached)
        return
      }
      const file=path==='/'?'index.html':path.slice(1)
      requireValid(/^(?:(?:assets|everline|ps99|fonts)\/)?[\w.-]+$/.test(file)&&Object.hasOwn(mime,extname(file)),'Not found',404)
      const target=join(site,file)
      requireValid(statSync(target,{throwIfNoEntry:false})?.isFile(),'Not found',404)
      res.setHeader('Content-Type',mime[extname(file)])
      if(file.startsWith('assets/'))res.setHeader('Cache-Control','private, max-age=86400')
      createReadStream(target).on('error',()=>res.destroy()).pipe(res)
    }catch(e){
      if(!res.headersSent)reply(e.status||500,{error:e.status?e.message:'Server error'})
    }
  })
  server.on('close',()=>clearInterval(timer))
  server.requestTimeout=30000
  return server
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  if(!existsSync(join(site,'index.html')))throw Error('Missing site. Run npm run build first.')
  const dir=resolve(process.env.PS99_DIR||join(homedir(),'.ps99-dashboard'))
  const port=Number(process.env.PORT||3000)
  const server=makeServer(dir,{online:process.env.PS99_OFFLINE!=='1'}).listen(port,'127.0.0.1',()=>{
    console.log('Dashboard http://127.0.0.1:'+server.address().port+' | admin | Credentials: '+join(dir,'credentials.json'))
  })
  let stopping=false
  function stop(){
    if(stopping)return
    stopping=true
    server.close(()=>process.exit(0))
    server.closeIdleConnections()
    setTimeout(()=>{server.closeAllConnections();process.exit(0)},2500).unref()
  }
  process.on('SIGINT',stop)
  process.on('SIGTERM',stop)
}

