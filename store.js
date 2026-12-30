import {captureReport} from './reporting.js'
import {reportPresence} from './reporting.js'
import {mkdirSync,readFileSync,writeFileSync,renameSync,readdirSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {types,sizes,classes} from './catalog.js'

const hour=3600000
export function requireValid(ok,message,status=400){
  if(!ok)throw Object.assign(new Error(message),{status})
}
function title(s){
  requireValid(typeof s==='string'&&s.trim()&&s.length<=120,'Invalid name or category')
  return s.trim()
}
function count(n){
  requireValid(Number.isSafeInteger(n)&&n>=0,'Expected a nonnegative integer')
  return n
}
function item(row,group){
  const raw=title(group??row?.type??row?.class)
  const size=sizes.find(s=>s.toLowerCase()===raw.toLowerCase())
  const type=size?'Pet':types.find(t=>t.toLowerCase()===raw.toLowerCase())??'Item'
  const out={name:title(row?.name),type,qty:count(row.qty??1)}
  if(type==='Item'&&raw!=='Item')out.category=raw
  requireValid(out.qty>0,'Omit items with zero quantity')
  if(row.id!=null){
    requireValid(/^[1-9]\d{0,18}$/.test(String(row.id)),'id must be a Roblox thumbnail asset ID')
    out.id=String(row.id)
  }
  for(const key of ['level','rap','power'])if(row[key]!=null)out[key]=count(row[key])
  for(const key of ['category','rarity','sourceClass','itemId','displayName'])if(row[key]!=null)out[key]=title(row[key])
  if(type==='Pet'){
    const prefix=sizes.find(size=>out.name.toLowerCase().startsWith(size.toLowerCase()+' '))
    out.size=row.size??size??prefix??'Damage'
    out.variant=row.variant??'Normal'
    requireValid([...sizes,'Damage'].includes(out.size)&&classes.includes(out.variant),'Invalid pet size or variant')
    if(prefix===out.size)out.name=title(out.name.slice(prefix.length))
  }
  return out
}
function snapshot(input,previous,now){
  const {sentAt=now,items,groups}=input
  requireValid(Number.isSafeInteger(sentAt)&&sentAt>1e12&&sentAt<=now+60000,'Use Unix milliseconds for sentAt')
  requireValid(!previous||sentAt>previous.sentAt,'Duplicate or older snapshot',409)
  requireValid(items===undefined||groups===undefined,'Choose items or groups')
  const acc={...previous,name:previous?.name??input.name,sentAt,receivedAt:now,items:previous?.items??[]}
  if(items!==undefined){
    requireValid(Array.isArray(items)&&items.length<=5000,'Expected items array (max 5000)')
    acc.items=items.map(row=>item(row))
  }
  if(groups!==undefined){
    requireValid(groups&&typeof groups==='object'&&!Array.isArray(groups),'Invalid groups')
    for(const [type,rows] of Object.entries(groups)){
      requireValid(types.includes(type)&&Array.isArray(rows)&&rows.length<=5000,'Invalid group or too many rows')
      acc.items=acc.items.filter(row=>row.type!==type).concat(rows.map(row=>item(row,type)))
    }
  }
  requireValid(acc.items.length<=5000,'Maximum 5000 rows per account')
  if(input.stats!==undefined){
    requireValid(input.stats&&typeof input.stats==='object'&&!Array.isArray(input.stats),'Expected numeric stats')
    const pairs=Object.entries(input.stats)
    requireValid(pairs.length<=64&&pairs.every(([k,n])=>k.trim()&&k.length<=48&&Number.isFinite(n)),'Invalid stats')
    acc.stats=Object.fromEntries(pairs)
  }
  if(input.rank!=null)acc.rank=count(input.rank)
  for(const key of ['displayName','joined'])if(input[key]!=null)acc[key]=title(input[key])
  if(input.hugeTotal!=null||previous?.hugeTotal!=null){
    const current=input.hugeTotal==null?previous.hugeTotal:count(input.hugeTotal)
    const delta=current-(previous?.hugeTotal??current)
    acc.hugeTotal=current
    acc.history=(previous?.history??[]).filter(([at])=>at>now-hour)
    if(delta>0)acc.history.push([now,delta])
  }
  captureReport(input,previous,acc,now,requireValid)
  return acc
}
export function createStore(dir){
  mkdirSync(dir,{recursive:true,mode:0o700})
  const accounts=new Map()
  const validName=name=>typeof name==='string'&&/^[a-zA-Z0-9_]{1,20}$/.test(name)&&!/^(con|prn|aux|nul|com\d|lpt\d)$/i.test(name)
  for(const file of readdirSync(dir)){
    if(!file.endsWith('.json'))continue
    try{
      const acc=JSON.parse(readFileSync(join(dir,file),'utf8'))
      if(!validName(acc.name)||file!==acc.name.toLowerCase()+'.json'||!Array.isArray(acc.items))throw Error()
      accounts.set(acc.name.toLowerCase(),acc)
    }catch{console.warn('Skipped unreadable account',file)}
  }
  return {
    save(input,now=Date.now()){
      requireValid(validName(input?.name??input?.user),'Invalid Roblox username')
      input={...input,name:input.name??input.user}
      const key=input.name.toLowerCase()
      const acc=snapshot(input,accounts.get(key),now)
      const file=join(dir,key+'.json')
      // No await between timestamp comparison and rename. One writer process per directory.
      writeFileSync(file+'.tmp',JSON.stringify(acc),{mode:0o600})
      renameSync(file+'.tmp',file)
      accounts.set(key,acc)
      return acc.receivedAt
    },
    remove(name){
      requireValid(validName(name),'Invalid Roblox username')
      const key=name.toLowerCase()
      rmSync(join(dir,key+'.json'),{force:true})
      accounts.delete(key)
    },
    list(now=Date.now()){
      return Array.from(accounts.values(),({history,hugeTotal,...acc})=>({
        ...reportPresence(acc,now),hugePerHour:history?.reduce((n,[at,delta])=>n+(at>now-hour?delta:0),0)
      }))
    }
  }
}
