import {profiles,pets,sizes,emptyRule,ruleFrom} from './catalog.js'

export const titles=['Pet','Inventory','Potion','Enchant']
export const boards=[
  ['value','RAP Top','/everline/diamond.png'],
  ['rap','Pet RAP','/ps99/15201636161.png'],
  ['hourly','Huge/h by Account','/everline/badges-Huge.png'],
  ['damage','Pet Damage','/ps99/14968223807.png'],
  ['leaderboard','Leaderboard','/everline/icons-crown.png']
]
export function supplyRules(config){
  if(config?.rules?.length)return config.rules.map(ruleFrom)
  if(config?.ids?.length)return config.ids.map(id=>({...emptyRule(),legacyId:String(id)}))
  return [emptyRule()]
}

export function getStats(data){
  const settings=data.stats||{}
  const visible=Object.fromEntries(boards.map(([key])=>[key,settings.visible?.[key]??true]))
  return {...settings,visible:{...settings.visible,...visible}}
}

// Only rank measured values. A missing hourly reading is not a zero.
export function rankAccounts(accounts,rows,field){
  const totals=new Map()
  if(sizes.includes(field)){
    for(const account of accounts)if(account.groupReceivedAt?.Pet||account.items?.some(row=>row.type==='Pet'))totals.set(account.name,0)
  }
  for(const row of rows){
    const amount=field==='rap'?(Number.isFinite(row.rap)?row.qty*row.rap:null):row.size===field?row.qty:0
    if(amount!=null)totals.set(row.player,(totals.get(row.player)||0)+amount)
  }
  return accounts.map(({name,hugePerHour},index)=>({
    name,index,value:field==='hourly'?hugePerHour:totals.get(name)
  })).filter(a=>Number.isFinite(a.value)).sort((a,b)=>b.value-a.value)
}

export const getRanks=()=>Object.fromEntries(['rap','hourly',...sizes].map(field=>[field,rankAccounts(profiles,pets,field)]))
