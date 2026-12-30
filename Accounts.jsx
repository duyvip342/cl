import React from 'react'
import {Art} from './Art'
import {Trash2} from 'lucide-react'
import {Dialog} from './Dialog'

import {profiles} from './catalog'
import {reportPresence} from './reporting'

const cadence=seconds=>seconds==null?'Measuring…':seconds>=60?(Math.round(seconds/6)/10)+' min':(Math.round(seconds*10)/10)+' sec'

export function Person(){
  return <img className="person" src="/everline/players.png" alt="" draggable={false}/>
}

function Profile({index,openInventory,deleteAccount}){
  const [now,setNow]=React.useState(Date.now)
  const [confirm,setConfirm]=React.useState(false)
  const [busy,setBusy]=React.useState(false)
  const [error,setError]=React.useState('')
  React.useEffect(()=>{const t=setInterval(()=>setNow(Date.now()),1000);return ()=>clearInterval(t)},[])
  const account=reportPresence(profiles[index],now)
  const {name,displayName,rank,joined,receivedAt,stats,tracking}=account
  const state=account.online===true?'online':account.online===false?'offline':'unknown'
  const label=state==='unknown'?'Waiting for reports':state==='online'?'Online':'Offline'
  async function remove(){
    setBusy(true);setError('')
    try{await deleteAccount(name)}
    catch{setError('Could not delete this account. Please try again.');setBusy(false)}
  }
  const details=['@'+name,rank!=null&&'Rank '+rank,joined&&'Joined '+joined,receivedAt&&'Updated '+new Date(receivedAt).toLocaleString()].filter(Boolean)
  return <article className="profile-card glass">
    <div className="identity">
      <div className="portrait"><Art account={index}/></div>
      <div className="bio">
        <div>PUBLIC PROFILE</div>
        <h2>{displayName||name}</h2>
        <div className={'presence-bar '+state} role="status" aria-label={label}>
          <span className="presence-dots" aria-hidden="true">{[0,1,2,3,4].map(i=><i key={i}/>)}</span>
          <span>{label}</span>
        </div>
        <div className="profile-meta"><div>{details.join(' · ')}</div>
          <div>Report interval: {cadence(account.reportIntervalSeconds)}{!account.presenceMeasured&&tracking?' · Expected '+cadence(tracking.intervalSeconds):''}</div>
        </div>
      </div>
      <div className="profile-actions">
      <button onClick={openInventory} className="inventory">Open inventory
        <Art kind={1}/>
      </button>
      <button className="delete-account" onClick={()=>setConfirm(true)}><Trash2/>Delete account</button>
      </div>
    </div>
    {tracking&&<details className="report-selection"><summary>Reported data settings</summary>{Object.entries(tracking.groups).map(([name,g])=><div key={name}><b>{name}: {g.enabled?'On':'Off'}</b>{g.enabled&&g.rules.map((r,i)=><p key={i}>{r.class} · {r.name} · {Array.isArray(r.rarities??r.level)?(r.rarities??r.level).join(', '):r.rarities??r.level}</p>)}</div>)}</details>}
    {stats&&<div className="account-stats">{Object.entries(stats).map(([label,n])=>
      <span key={label}>{label} <b>{n.toLocaleString('en')}</b></span>)}</div>}
    {confirm&&<Dialog title="Delete account?" close={()=>setConfirm(false)} busy={busy}>
      <p>Delete all saved inventory, statistics and report history for <b>@{name}</b>?</p>
      <p>The account will appear again when it sends a new report.</p>
      {error&&<p role="alert" className="dialog-error">{error}</p>}
      <div className="dialog-actions"><button disabled={busy} onClick={()=>setConfirm(false)}>Cancel</button>
        <button className="delete-account" disabled={busy} onClick={remove}>{busy?'Deleting…':'Delete all data'}</button></div>
    </Dialog>}
  </article>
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
      <section className="workspace-content"><Profile key={profiles[index].name} openInventory={openInventory} index={index} deleteAccount={deleteAccount}/></section>
    </main>
  </>
}
