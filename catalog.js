export const classes=['Normal','Golden','Rainbow','Shiny','Shiny Golden','Shiny Rainbow']
export const sizes=['Huge','Titanic','Gargantuan']
export const types=['Pet','Item','Potion','Enchant']
export const groups=[...sizes,'Custom Pet']

// Each account supplies name, optional profile fields, hugePerHour and inventory rows.
// Rows use type, id, name, qty plus size, variant, rarity, power, rap or level when available.
export let profiles=[],players=[],inventory=types.map(()=>[]),pets=[]
export function loadProfiles(rows){
  profiles=rows
  players=rows.map(profile=>profile.name)
  inventory=types.map(type=>rows.flatMap(({name,items})=>
    items.filter(row=>row.type===type).map(row=>({...row,player:name}))))
  pets=inventory[0]
}
const roman=['','I','II','III','IV','V','VI','VII','VIII','IX','X','XI','XII']
export const total=rows=>rows.reduce((sum,r)=>sum+r.qty,0)
const norm=s=>String(s??'').trim().toLowerCase().replace(/\s+/g,' ')
export const emptyRule=()=>({cls:'',name:'',levels:[''],rarity:''})
export function ruleFrom(value){
  if(Array.isArray(value)){
    const [name,cls,rarity]=value
    return {...emptyRule(),name,cls,rarity}
  }
  return {...emptyRule(),...value}
}
export const validRule=r=>!!(r.legacyId||norm(r.cls))
function levelNumber(value){
  const text=norm(value)
  const index=roman.indexOf(text.toUpperCase())
  return index>0?index:Number(text)
}
export const levelsOf=r=>[...new Set(r.levels.flatMap(v=>v.split(',')).map(norm).filter(Boolean))]
export function matchesRule(p,r){
  if(r.legacyId)return String(p.id)===r.legacyId
  if(!validRule(r))return false
  const cls=norm(r.cls)
  const aliases=p.size?['Pet',p.category,p.sourceClass,p.rarity,p.size==='Damage'?'':'Exclusive',p.size,p.variant,p.size==='Damage'?'Normal':'',p.size==='Titanic'?'ttn':'',p.size==='Gargantuan'?'gag':'']:
    [p.type,p.sourceClass,p.category,...(p.type==='Item'?['Inventory','Misc','Miscellaneous',p.name]:[])]
  if(cls!=='all'&&!aliases.some(alias=>norm(alias)===cls))return false
  const wanted=norm(r.name)
  if(wanted){
    const name=norm(p.name)
    const base=p.level?name.replace(/ (?:[ivx]+|[0-9]+)$/,''):name
    if(wanted!=='all'&&![name,base,base.replace(/ potion$/,''),norm(p.itemId),norm(p.displayName),norm(p.size),norm(p.size)+' '+base].includes(wanted))return false
  }
  const levels=levelsOf(r)
  if(levels.length&&!levels.includes('all')&&(!p.level||!levels.some(l=>levelNumber(l)===levelNumber(p.level))))return false
  const allowed=r.rarity.split(',').map(norm).filter(Boolean)
  return !allowed.length||allowed.includes('all')||allowed.includes(norm(p.rarity))||allowed.includes(norm(p.variant))
}

export function customPets(rows,{flags,pets:fields}){
  const rules=flags['Custom Pet']?fields.filter(validRule):[]
  const best=new Map()
  if(flags['Best Damage']){
    for(const p of rows)if(p.power>(best.get(p.player)||0))best.set(p.player,p.power)
  }
  return rows.filter(p=>(flags.Normal && p.size==='Damage') ||
    (p.power && best.get(p.player)===p.power) || rules.some(rule=>matchesRule(p,rule)))
}

export function stacks(rows){
  const map=new Map()
  for(const row of rows){
    const key=[row.sourceClass??row.category??row.type,row.itemId??row.name,row.size,row.level,row.variant,row.rarity].join('/')
    if(!map.has(key))map.set(key,{...row,key,qty:0,owners:new Set(),ownerQuantities:new Map()})
    const stack=map.get(key)
    stack.qty+=row.qty
    stack.owners.add(row.player)
    stack.ownerQuantities.set(row.player,(stack.ownerQuantities.get(row.player)||0)+row.qty)
  }
  return [...map.values()]
}
