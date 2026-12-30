const assetIds=new Set(["108242446619492", "130525621588743", "135125751282892", "14968171653", "14968178095", "14968188553", "14968191202", "14968199094", "14968208845", "14968209124", "14968223807", "14968281826", "14968294565", "14976375591", "14976376935", "14976423228", "14976434470", "14976455394", "14976518880", "14976548258", "14976564553", "14976586764", "14976593327", "14976631515", "14976633736", "14976642572", "14976647939", "14976669980", "15000810910", "15000940153", "15020966003", "15020966368", "15020966601", "15020966853", "15020967109", "15030237790", "15030239092", "15030239929", "15030240936", "15030242315", "15030243121", "15057347575", "15057348192", "15092672146", "15201628877", "15201636161", "15260480028", "15260480400", "15260482561", "15549792977", "15581313849", "85770840304413", "96710812218566", "99540557591138"])
const base='https://ps99.biggamesapi.io/api/'
const thumbs='https://thumbnails.roblox.com/v1/'
const collections={Pet:'Pets',Item:'MiscItems',Potion:'Potions',Enchant:'Enchants'}
const norm=s=>s.trim().toLowerCase()
const petName=p=>(p.size&&p.size!=='Damage'?p.size+' ':'')+p.name
const key=(type,name,level=0)=>[type,norm(name),level].join('|')
const imageUrl=url=>typeof url==='string'&&/^https:\/\/[\w.-]+\.rbxcdn\.com\//i.test(url)
const asset=s=>s?.match?.(/^rbxassetid:\/\/(\d+)$/)?.[1]
async function json(url,options){
  const res=await fetch(url,{...options,signal:AbortSignal.timeout(15000)})
  if(!res.ok)throw Error('HTTP '+res.status)
  const result=await res.json()
  if(!Array.isArray(result.data))throw Error('Missing data')
  return result.data
}

// Public lookups are batched and independent from accepting snapshots.
export function createEnricher(root,changed,request=json){
  const images=new Map(),avatars=new Map(),users=new Map(),local=new Map()
  const lists=new Map(),expires=new Map(),retry=new Map()
  let prices=new Map(),busy=false
  function bundled(id){
    if(!local.has(id))local.set(id,assetIds.has(String(id)))
    return local.get(id)
  }
  async function load(type){
    if(expires.get(type)>Date.now())return
    expires.set(type,Date.now()+60000)
    const data=await request(base+(type==='rap'?'rap':'collection/'+collections[type]))
    const map=new Map()
    for(const {configName,configData:c,category,value} of data){
      if(!c)continue
      if(type==='rap'){
        if(category==='Pet'&&c.id&&Number.isFinite(value)){
          const variant=(c.sh?'Shiny ':'')+(['Normal','Golden','Rainbow'][c.pt??0]??'')
          map.set(key('Pet',c.id,c.sh&&!c.pt?'Shiny':variant.trim()),value)
        }
        continue
      }
      const name=configName.split(' | ').at(-1)
      const tiers=Array.isArray(c.Tiers)?c.Tiers:[c]
      tiers.forEach((tier,i)=>{
        if(!tier)return
        const meta={id:asset(tier.thumbnail||tier.Icon),gold:asset(tier.goldenThumbnail),
          rarity:(tier.rarity||tier.Rarity)?._id,category}
        const level=c.Tiers?i+1:0
        for(const alias of [name,tier.DisplayName,tier.name].filter(Boolean)){
          map.set(key(type,alias,level),meta)
          if(alias===tier.DisplayName||i===0)map.set(key(type,alias),meta)
        }
      })
    }
    if(type==='rap')prices=map
    else lists.set(type,map)
    expires.set(type,Date.now()+(type==='rap'?900000:21600000))
    changed()
  }
  function describe(p){
    const name=petName(p)
    const list=lists.get(p.type)
    const meta=list?.get(key(p.type,name,p.level))??list?.get(key(p.type,name.replace(/ Potion$/i,''),p.level))
    const id=p.id||(p.variant?.includes('Golden')&&meta?.gold)||meta?.id
    const src=id&&(bundled(id)?'/ps99/'+id+'.png':images.get(id))
    return {...p,id:id||p.name,src,category:p.category??meta?.category,rarity:p.rarity??meta?.rarity,
      rap:p.rap??(p.type==='Pet'?prices.get(key('Pet',name,p.variant)):undefined)}
  }
  async function fill(kind,ids,map){
    const now=Date.now()
    const batch=[...new Set(ids)].filter(id=>!map.has(id)&&!(retry.get(kind+id)>now)).slice(0,50)
    if(!batch.length)return
    for(const id of batch)retry.set(kind+id,now+60000)
    if(kind==='name'){
      const data=await request('https://users.roblox.com/v1/usernames/users',{
        method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({usernames:batch,excludeBannedUsers:false})
      })
      for(const row of data)map.set(norm(row.requestedUsername||row.name),String(row.id))
    }else{
      const path=kind==='avatar'?'users/avatar-headshot?userIds=':'assets?assetIds='
      const results=await request(thumbs+path+batch.join(',')+'&size=150x150&format=Png&isCircular=false')
      for(const row of results)if(imageUrl(row.imageUrl))map.set(String(row.targetId),row.imageUrl)
    }
    changed()
  }
  async function refresh(accounts){
    if(busy||!accounts.length)return
    busy=true
    const attempt=async fn=>{try{await fn()}catch(e){console.warn('Public metadata unavailable:',e.message)}}
    try{
      const items=accounts.flatMap(a=>a.items)
      const names=accounts.map(a=>norm(a.name))
      await attempt(()=>fill('name',names,users))
      await attempt(()=>fill('avatar',names.map(n=>users.get(n)).filter(Boolean),avatars))
      for(const type of new Set(items.map(p=>p.type)))await attempt(()=>load(type))
      const ids=items.map(describe).filter(p=>!p.src&&/^\d+$/.test(p.id)).map(p=>p.id)
      await attempt(()=>fill('asset',ids,images))
      if(items.some(p=>p.type==='Pet'&&p.rap==null))await attempt(()=>load('rap'))
    }finally{busy=false}
  }
  return {refresh,apply:accounts=>accounts.map(a=>({...a,avatar:avatars.get(users.get(norm(a.name))),items:a.items.map(describe)}))}
}
