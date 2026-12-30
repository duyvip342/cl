import {reportPresence} from '../reporting.js'
import {timingSafeEqual} from 'node:crypto'
import {snapshot,validName,requireValid} from './schema.mjs'
import {createEnricher} from './enrich.mjs'

const security={
  'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',
  'Content-Security-Policy':"default-src 'self'; img-src 'self' data: https://*.rbxcdn.com; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'"
}
function json(value,status=200,extra={}){
  return new Response(JSON.stringify(value),{status,headers:{...security,'Content-Type':'application/json; charset=utf-8',...extra}})
}
function same(a,b){const x=Buffer.from(a||''),y=Buffer.from(b);return x.length===y.length&&timingSafeEqual(x,y)}
async function body(req){
  requireValid(/^application\/json\b/i.test(req.headers.get('content-type')||''),'Expected application/json',415)
  const reader=req.body?.getReader();requireValid(reader,'Missing body')
  const parts=[];let bytes=0
  while(true){const {done,value}=await reader.read();if(done)break;bytes+=value.length;if(bytes>2097152){await reader.cancel();requireValid(false,'Maximum body size is 2 MiB',413)}parts.push(value)}
  const data=new Uint8Array(bytes);let offset=0
  for(const p of parts){data.set(p,offset);offset+=p.length}
  try{return JSON.parse(new TextDecoder().decode(data))}catch{requireValid(false,'Invalid JSON')}
}
export default {
  async fetch(req,env){
    try{
      const url=new URL(req.url)
      if(url.pathname==='/api/health')return json({ok:true,hosting:'cloudflare'})
      if(!env.DASH_PASSWORD||!env.REPORT_TOKEN)return json({error:'Hosting configuration pending'},503)
      const auth=req.headers.get('authorization')
      if(url.pathname==='/api/report'){
        requireValid(req.method==='POST','POST only',405)
        requireValid(same(auth,'Bearer '+env.REPORT_TOKEN),'Invalid write token',401)
        return env.DASHBOARD.get(env.DASHBOARD.idFromName('personal')).fetch(req)
      }
      if(!same(auth,'Basic '+btoa('admin:'+env.DASH_PASSWORD)))return json({error:'Login required'},401,{'WWW-Authenticate':'Basic realm="Inventory"'})
      if(url.pathname.startsWith('/api/'))return env.DASHBOARD.get(env.DASHBOARD.idFromName('personal')).fetch(req)
      requireValid(req.method==='GET'||req.method==='HEAD','GET only',405)
      const response=await env.ASSETS.fetch(req)
      const wrapped=new Response(response.body,response)
      for(const [k,v] of Object.entries(security))wrapped.headers.set(k,v)
      return wrapped
    }catch(e){return json({error:e.status?e.message:'Server error'},e.status||500)}
  }
}
export class Dashboard {
  constructor(ctx){
    this.ctx=ctx;this.sql=ctx.storage.sql;this.cache=null;this.expires=0
    this.sql.exec('CREATE TABLE IF NOT EXISTS accounts (name TEXT PRIMARY KEY, data TEXT NOT NULL)')
    this.enrich=createEnricher('',()=>{this.expires=0})
  }
  list(now=Date.now()){
    return [...this.sql.exec('SELECT data FROM accounts ORDER BY name')].map(({data})=>{
      const {history,hugeTotal,...acc}=JSON.parse(data)
      return reportPresence({...acc,hugePerHour:history?.reduce((n,[at,delta])=>n+(at>now-3600000?delta:0),0)},now)
    })
  }
  async fetch(req){
    try{
      const path=new URL(req.url).pathname
      if(path==='/api/report'){
        const input=await body(req)
        requireValid(validName(input?.name??input?.user),'Invalid Roblox username')
        const name=input.name??input.user,key=name.toLowerCase()
        const old=[...this.sql.exec('SELECT data FROM accounts WHERE name = ?',key)][0]
        const acc=snapshot({...input,name},old?JSON.parse(old.data):undefined,Date.now())
        this.sql.exec('INSERT INTO accounts (name,data) VALUES (?,?) ON CONFLICT(name) DO UPDATE SET data=excluded.data',key,JSON.stringify(acc))
        this.expires=0
        return json({ok:true,receivedAt:acc.receivedAt})
      }
      if(path==='/api/state'&&req.method==='GET'){
        if(Date.now()>=this.expires){
          const rows=this.list();this.cache=JSON.stringify(this.enrich.apply(rows));this.etag='"'+crypto.randomUUID()+'"';this.expires=Math.min(Date.now()+60000,...rows.map(r=>r.offlineAt).filter(at=>at>Date.now()))
          this.ctx.waitUntil(this.enrich.refresh(rows).catch(()=>{}))
        }
        const headers={...security,ETag:this.etag,'Content-Type':'application/json; charset=utf-8'}
        if(req.headers.get('if-none-match')===this.etag)return new Response(null,{status:304,headers})
        return new Response(this.cache,{headers})
      }
      if(path.startsWith('/api/accounts/')&&req.method==='DELETE'){
        const name=decodeURIComponent(path.slice('/api/accounts/'.length));requireValid(validName(name),'Invalid username')
        this.sql.exec('DELETE FROM accounts WHERE name = ?',name.toLowerCase());this.expires=0
        return json({ok:true})
      }
      return json({error:'Not found'},404)
    }catch(e){return json({error:e.status?e.message:'Server error'},e.status||500)}
  }
}
