import React from 'react'
import {Art} from './Art'
import {players,pets,stacks} from './catalog'
import {ScrollList} from './ScrollList'
import {Dialog} from './Dialog'
import './inventory.css'

export const InventoryItems=React.memo(function InventoryItems({items,type,openAccount,fullNames=false}){
  const [petKey,showOwners]=React.useState(null)
  const isPet=type===0
  const active=petKey?stacks(pets).find(p=>p.key===petKey):null
  return <>
    <div className="item-grid">{items.map(p=>{
      const name=fullNames&&p.size&&p.size!=='Damage'?p.size+' '+p.name:p.name
      return <article key={p.key} title={[p.variant,p.rarity,...p.owners].filter(Boolean).join(' · ')}>
        {isPet&&<button className="pet-details-trigger" aria-label={'View owners of '+name+' '+p.variant} onClick={()=>showOwners(p.key)}/>}
        <span className="stack-art"><img src={p.src||['/ps99/14968191202.png','/everline/inventory.png','/ps99/15057347575.png','/ps99/15057348192.png'][type]} alt=""/>{isPet&&<b>x{p.qty}</b>}</span>
        <div><strong>{name}</strong><small>{[p.sourceClass,p.variant,p.rarity,p.level?'Tier '+p.level:null].filter(Boolean).join(' · ')}</small><small>{!isPet&&<b>x{p.qty} · </b>}{p.owners.size} {p.owners.size===1?'account':'accounts'}</small></div>
      </article>
    })}</div>
    {petKey&&<Dialog title={active?[active.size==='Damage'?'':active.size,active.name].filter(Boolean).join(' '):'Pet owners'} close={()=>showOwners(null)}>
      {active?<><p>{[active.variant,active.rarity].filter(Boolean).join(' · ')} · {active.qty} pets · {active.owners.size} accounts</p>
        <ScrollList label="Pet owners" className="pet-owners">{[...active.ownerQuantities].sort(([a],[b])=>a.localeCompare(b)).map(([name,qty])=>
          <button key={name} onClick={()=>{showOwners(null);openAccount(name)}}><Art account={players.indexOf(name)}/><span>{name}</span><b>x{qty}</b></button>
        )}</ScrollList></>:<p>No accounts currently own this pet in the reported data.</p>}
    </Dialog>}
  </>
})
