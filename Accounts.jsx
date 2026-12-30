import React from 'react'
import {Art} from './Art'

import {profiles} from './catalog'
import {reportPresence} from './reporting'

const cadence=seconds=>seconds==null?'Đang đo':seconds>=60?(Math.round(seconds/6)/10)+' phút':(Math.round(seconds*10)/10)+' giây'

export function Person(){
  return <img className="person" src="/everline/players.png" alt="" draggable={false}/>
}

function Profile({index,openInventory}){
  const [now,setNow]=React.useState(Date.now)
  React.useEffect(()=>{const t=setInterval(()=>setNow(Date.now()),1000);return ()=>clearInterval(t)},[])
  const account=reportPresence(profiles[index],now)
  const {name,displayName,rank,joined,receivedAt,stats,tracking}=account
  const details=['@'+name,rank!=null&&'Rank '+rank,joined&&'Joined '+joined,receivedAt&&'Updated '+new Date(receivedAt).toLocaleString()].filter(Boolean)
  return <article className="profile-card glass">
    <div className="identity">
      <div className="portrait"><Art account={index}/></div>
      <div className="bio">
        <div>PUBLIC PROFILE</div>
        <h2>{displayName||name}</h2>
        <strong style={{color:account.online===true?'#78e6ad':account.online===false?'#ff9191':'#d4baff'}}>{account.online===true?'Online':account.online===false?'Offline':'Chưa đo nhịp gửi'}</strong>
        <div>Nhịp gửi thực tế: {cadence(account.reportIntervalSeconds)}{!account.presenceMeasured&&tracking?' · Dự kiến '+cadence(tracking.intervalSeconds):''}</div>
        <div>{details.join(' · ')}</div>
      </div>
      <button onClick={openInventory} className="inventory">Open inventory
        <Art kind={1}/>
      </button>
    </div>
    {tracking&&<details className="report-selection"><summary>Dữ liệu script đang gửi</summary>{Object.entries(tracking.groups).map(([name,g])=><div key={name}><b>{name}: {g.enabled?'Bật':'Tắt'}</b>{g.enabled&&g.rules.map((r,i)=><p key={i}>{r.class} · {r.name} · {Array.isArray(r.rarities??r.level)?(r.rarities??r.level).join(', '):r.rarities??r.level}</p>)}</div>)}</details>}
    {stats&&<div className="account-stats">{Object.entries(stats).map(([label,n])=>
      <span key={label}>{label} <b>{n.toLocaleString('en')}</b></span>)}</div>}
  </article>
}

export function Accounts({index,pick,openInventory}){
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
      <section className="workspace-content" aria-live="polite"><Profile openInventory={openInventory} index={index}/></section>
    </main>
  </>
}
