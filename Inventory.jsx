import React, {useState} from 'react'
import {Search,X,ChevronDown,Users,Check} from 'lucide-react'
import {Art,Badge} from './Art'
import {players,classes,types,groups,inventory,pets,total,customPets,stacks,matchesRule} from './catalog'
import {supplyRules} from './metrics'
import {readSettings} from './settings'
import {ScrollList} from './ScrollList'
import {Dialog} from './Dialog'
import './inventory.css'

const baseRarities=['Any rarity','Exclusive','Epic','Rare','Basic']
const variants=['Any class',...classes]

function Players({selected,pick}){
  function toggle(player){
    pick(selected.includes(player)?selected.filter(p=>p!==player):[...selected,player])
  }
  const ref=React.useRef(null)
  React.useEffect(()=>{
    function close(e){
      if(!ref.current?.contains(e.target))ref.current.open=false
    }
    document.addEventListener('pointerdown',close)
    return ()=>document.removeEventListener('pointerdown',close)
  },[])
  return <details className="player-menu" ref={ref}
    onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))e.currentTarget.open=false}}
    onKeyDown={e=>{if(e.key==='Escape'){ref.current.open=false;ref.current.querySelector('summary').focus()}}}>
    <summary><Users/>{selected.length===0?'Select accounts':selected.length===1?selected[0]:selected.length+' accounts'}<ChevronDown/></summary>
    <div role="group" aria-label="Accounts">
      {!players.length?<p className="no-players">No accounts yet</p>:<>
      <div className="selection-head">{selected.length} selected<button disabled={!selected.length} onClick={()=>pick([])}>Clear</button></div>
      <ScrollList label="Select accounts" className="account-options">
      {players.map((p,i)=><button key={p} aria-pressed={selected.includes(p)} onClick={()=>toggle(p)}>
        <Art account={i}/>{p}<span className="check-box">{selected.includes(p)&&<Check/>}</span>
      </button>)}
      </ScrollList></>}
    </div>
  </details>
}
function Filter({labels,value,onChange}){
  return <div className="chip-line" role="group" aria-label={labels[0]}>
    {labels.map(label=><button key={label} aria-pressed={value===label} onClick={()=>onChange(label)}>{label}</button>)}
  </div>
}

export function Inventory({selected,pick,openAccount}){
  const [type,setType]=useState(0)
  const [group,setGroup]=useState(groups[0])
  const [search,find]=useState('')
  const [rarity,setRarity]=useState('Any rarity')
  const [variant,setVariant]=useState('Any class')
  const [config]=useState(readSettings)
  const [petKey,showOwners]=useState(null)
  const activePet=petKey?stacks(pets).find(p=>p.key===petKey):null
  const rarities=[...new Set([...baseRarities,...pets.map(p=>p.rarity).filter(Boolean)])]
  const isPet=type===0
  const track=config.supplies?.[type]
  const rules=supplyRules(track)
  const owners=new Set(selected)
  const owned=inventory[type].filter(p=>(!owners.size||owners.has(p.player))&&
    (!track?.custom||rules.some(rule=>matchesRule(p,rule))))
  const byGroup=isPet?{'Custom Pet':customPets(owned,config)}:{}
  for(const p of owned)if(p.size&&config.flags?.[p.size]!==false)(byGroup[p.size]??=[]).push(p)
  const query=search.trim().toLowerCase()
  const matches=p=>(rarity==='Any rarity'||p.rarity===rarity)&&(variant==='Any class'||p.variant===variant)&&
    (p.size+' '+p.name).toLowerCase().includes(query)
  const filtered=Object.fromEntries(groups.map(name=>[name,(byGroup[name]||[]).filter(matches)]))
  const results=stacks(isPet?filtered[group]:owned)
  const hint=!players.length?'Waiting for account data.':isPet&&group==='Custom Pet'&&!byGroup[group].length?
    'Choose Normal, Best Damage or Custom Pet in Setting → Track.':
    track?.custom?'No matches. Check your filters in Setting → Track.':'No matches for these filters.'
  function reset(){
    setRarity('Any rarity');setVariant('Any class');find('')
  }
  return <main className="inventory-layout">
    <aside aria-label="Inventory categories">{types.map((name,i)=>
      <button key={name} aria-pressed={type===i} onClick={()=>setType(i)}>
        {i===1?<img src="/ps99/15000940153.png" alt=""/>:<Art kind={i}/>}{name}
      </button>
    )}</aside>
    <section className="inv-body">
      <div className="glass inv-heading">
        <Art kind={1}/><div><h1>Inventory</h1><small>{selected.length||players.length} {(selected.length||players.length)===1?'player':'players'}</small></div>
        <Players selected={selected} pick={pick}/>
        {isPet&&<label className="search-box"><Search/><input aria-label="Search pets" type="search" value={search} onChange={e=>find(e.target.value)} placeholder="Search pets..."/></label>}
      </div>
      {isPet&&<div className="glass filters">
          <Filter labels={rarities} value={rarity} onChange={setRarity}/>
          <Filter labels={variants} value={variant} onChange={setVariant}/>
      </div>}
      {isPet&&<div className="group-tabs">{groups.map(name=>{
        const count=total(filtered[name])
        return <button key={name} aria-pressed={group===name} onClick={()=>setGroup(name)}>
          <Badge name={name}/><span>{name}<small>{count} {count===1?"pet":"pets"}</small></span>
        </button>})}</div>}
      <div className="glass results">
        <h2>{isPet?group:types[type]} <small aria-live="polite">{total(results)} found</small>
          {isPet&&(search||rarity!=='Any rarity'||variant!=='Any class')&&<button onClick={reset}><X/>Clear filters</button>}
        </h2>
        <div className="item-grid">{results.map(p=>
          <article key={p.key} title={[p.variant,p.rarity,...p.owners].filter(Boolean).join(' · ')}>
            {isPet&&<button className="pet-details-trigger" aria-label={'View owners of '+p.name+' '+p.variant} onClick={()=>showOwners(p.key)}/>}
            <span className="stack-art"><img src={p.src||['/ps99/14968191202.png','/everline/inventory.png','/ps99/15057347575.png','/ps99/15057348192.png'][type]} alt=""/>{isPet&&<b>x{p.qty}</b>}</span>
            <div><strong>{p.name}</strong><small>{[p.sourceClass,p.variant,p.rarity,p.level?'Tier '+p.level:null].filter(Boolean).join(' · ')}</small><small>{!isPet&&<b>x{p.qty} · </b>}{p.owners.size} {p.owners.size===1?'account':'accounts'}</small></div>
          </article>)}</div>
        {!results.length&&<p>{hint}</p>}
      </div>
    </section>
    {petKey&&<Dialog title={activePet?[activePet.size==='Damage'?'':activePet.size,activePet.name].filter(Boolean).join(' '):'Pet owners'} close={()=>showOwners(null)}>
      {activePet?<><p>{[activePet.variant,activePet.rarity].filter(Boolean).join(' · ')} · {activePet.qty} pets · {activePet.owners.size} accounts</p>
        <ScrollList label="Pet owners" className="pet-owners">{[...activePet.ownerQuantities].sort(([a],[b])=>a.localeCompare(b)).map(([name,qty])=>
          <button key={name} onClick={()=>openAccount(name)}><Art account={players.indexOf(name)}/><span>{name}</span><b>x{qty}</b></button>
        )}</ScrollList></>:<p>No accounts currently own this pet in the reported data.</p>}
    </Dialog>}
  </main>
}
