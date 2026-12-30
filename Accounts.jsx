import React from 'react'
import {Art} from './Art'
import {Trash2} from 'lucide-react'
import {Dialog} from './Dialog'
import {InventoryItems} from './InventoryItems'

import {profiles,types,stacks,total} from './catalog'
import {reportPresence} from './reporting'

export function Person(){
  return <img className="person" src="/everline/players.png" alt="" draggable={false}/>
}

function Profile({index,openInventory,deleteAccount,openAccount}){
  const [now,setNow]=React.useState(Date.now)
  const [confirm,setConfirm]=React.useState(false)
  const [busy,setBusy]=React.useState(false)
  const [error,setError]=React.useState('')
  React.useEffect(()=>{const t=setInterval(()=>setNow(Date.now()),1000);return ()=>clearInterval(t)},[])
  const account=reportPresence(profiles[index],now)
  const {name,displayName,rank,joined,receivedAt,items}=account
  const inventory=React.useMemo(()=>types.map(type=>stacks(items.filter(row=>row.type===type).map(row=>({...row,player:name})))),[items,name])
  const state=account.online===true?'online':account.online===false?'offline':'unknown'
  const label=state==='unknown'?'Waiting for reports':state==='online'?'Online':'Offline'
  async function remove(){
    setBusy(true);setError('')
    try{await deleteAccount(name)}
    catch{setError('Could not delete this account. Please try again.');setBusy(false)}
  }
  const details=['@'+name,rank!=null&&'Rank '+rank,joined&&'joined '+joined].filter(Boolean)
  return <>
  <article className="profile-card glass">
    <div className="identity">
      <div className="portrait"><Art account={index}/></div>
      <div className="bio">
        <div>PUBLIC PROFILE</div>
        <h2>{displayName||name}</h2>
        <div className="profile-meta">{details.join(' · ')}</div>
      </div>
      <div className="profile-actions">
      <button onClick={openInventory} className="inventory">Open inventory
        <Art kind={1}/>
      </button>
      <button className="delete-account" onClick={()=>setConfirm(true)}><Trash2/>Delete account</button>
      </div>
    </div>
    <div className={'profile-status-row '+state}>
      <span className="profile-status" role="status" aria-label={label}><i aria-hidden="true"/>{label}</span>
      {receivedAt&&<span className="last-report">Updated {new Date(receivedAt).toLocaleString()}</span>}
    </div>
    {confirm&&<Dialog title="Delete account?" close={()=>setConfirm(false)} busy={busy}>
      <p>Delete all saved inventory, statistics and report history for <b>@{name}</b>?</p>
      <p>The account will appear again when it sends a new report.</p>
      {error&&<p role="alert" className="dialog-error">{error}</p>}
      <div className="dialog-actions"><button disabled={busy} onClick={()=>setConfirm(false)}>Cancel</button>
        <button className="delete-account" disabled={busy} onClick={remove}>{busy?'Deleting…':'Delete all data'}</button></div>
    </Dialog>}
  </article>
  <section className="account-inventory" aria-label={'Full inventory of '+name}>
    <h2>Inventory <small>{total(items)} items</small></h2>
    {types.map((type,index)=>{
      const entries=inventory[index]
      return <section className="glass account-inventory-group" key={type} aria-label={type+' inventory'}>
        <h3><Art kind={index}/>{type}<small>{total(entries)} items</small></h3>
        {entries.length?<InventoryItems items={entries} type={index} openAccount={openAccount} fullNames/>:<p>No items received.</p>}
      </section>
    })}
  </section>
  </>
}

export function Accounts({index,pick,openInventory,deleteAccount}){
  if(!profiles.length)return <main className="glass no-accounts">
    <Person/><h1>No accounts yet</h1>
    <p>Profiles will appear here when account data is available.</p>
  </main>
  index=Math.min(Math.max(0,index),profiles.length-1)
  return <>
    <h1 className="page-title"><Person/>Account!</h1>
    <main className="workspace">
      <aside aria-label="Accounts">
        {profiles.map(({name},i)=><button key={name} aria-pressed={index===i} onClick={()=>pick(i)}>
          <Art account={i}/>{name}
        </button>)}
      </aside>
      <section className="workspace-content"><Profile key={profiles[index].name} openInventory={openInventory} index={index} deleteAccount={deleteAccount} openAccount={name=>pick(profiles.findIndex(p=>p.name===name))}/></section>
    </main>
  </>
}
