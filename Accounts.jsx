import React from 'react'
import {Art} from './Art'

import {profiles} from './catalog'

export function Person(){
  return <img className="person" src="/everline/players.png" alt="" draggable={false}/>
}

function Profile({index,openInventory}){
  const {name,displayName,rank,joined,receivedAt,stats}=profiles[index]
  const details=['@'+name,rank!=null&&'Rank '+rank,joined&&'Joined '+joined,receivedAt&&'Updated '+new Date(receivedAt).toLocaleString()].filter(Boolean)
  return <article className="profile-card glass">
    <div className="identity">
      <div className="portrait"><Art account={index}/></div>
      <div className="bio">
        <div>PUBLIC PROFILE</div>
        <h2>{displayName||name}</h2>
        <div>{details.join(' · ')}</div>
      </div>
      <button onClick={openInventory} className="inventory">Open inventory
        <Art kind={1}/>
      </button>
    </div>
    {stats&&<div className="account-stats">{Object.entries(stats).map(([label,n])=>
      <span key={label}>{label} <b>{n.toLocaleString('en')}</b></span>)}</div>}
  </article>
}

export function Accounts({index,pick,openInventory}){
  if(!profiles.length)return <main className="glass no-accounts">
    <Person/><h1>No accounts yet</h1>
    <p>Profiles will appear here when account data is available.</p>
  </main>
  return <>
    <h1 className="page-title"><Person/>Account!</h1>
    <main className="workspace">
      <aside aria-label="Accounts">
        {profiles.map(({name},i)=><button key={name} aria-pressed={index===i} onClick={()=>pick(i)}>
          <Art account={i}/>{name}
        </button>)}
      </aside>
      <section className="workspace-content" aria-live="polite"><Profile openInventory={openInventory} index={index}/></section>
    </main>
  </>
}
