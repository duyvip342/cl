import React,{useState} from 'react'
import {readSettings} from './settings'
import {boards,getStats,getRanks} from './metrics'
import {ScrollList} from './ScrollList'
import {Art,Badge,StatisticsIcon} from './Art'
import {pets,players,sizes,profiles} from './catalog'

const format=new Intl.NumberFormat('en',{notation:'compact',maximumFractionDigits:2})
const sumOf=rows=>rows.reduce((sum,row)=>sum+row.value,0)
const gem=<img src="/everline/diamond.png" alt=""/>

function Amount({amount}){
  return <b className="amount" title={amount.toLocaleString('en')}>{gem}{format.format(amount)}</b>
}

function AccountValue({selected,select,accounts}){
  const sum=sumOf(accounts)
  return <section className="glass account-value">
    <h2>{gem}RAP Top</h2>
    <div className="big-value" title={accounts.length?sum.toLocaleString('en'):undefined}>{accounts.length?format.format(sum):'—'} <small>RAP</small></div>
    <p>{accounts.length?'Total across '+accounts.length+' accounts':'Waiting for RAP data.'}</p>
    {!!accounts.length&&<><div className="rank-head">Account ranking
      <button aria-pressed={!selected} onClick={()=>select(null)}>All accounts</button>
    </div>
    <ScrollList className="account-ranks" label="Account ranking">
      {accounts.map((a,i)=><button key={a.name} className="rank-row" aria-pressed={selected===a.name} onClick={()=>select(a.name===selected?null:a.name)}>
        <span>{i+1}</span><Art account={a.index}/>{a.name}<Amount amount={a.value}/>
      </button>)}
    </ScrollList></>}
  </section>
}

function AccountRanks({hourly=false,ranks}){
  const [size,setSize]=useState('Huge')
  const rows=ranks[hourly?'hourly':size]
  const label=hourly?'Huge/h by Account':'Leaderboard'
  return <section className="glass item-board">
    <h2>{hourly?<Badge name="Huge"/>:<StatisticsIcon/>}{label}</h2>
    {hourly?<p>{rows.length?sumOf(rows)+' Huge/h across reporting accounts':'Waiting for hourly data.'}</p>:
      <div className="chip-line size-picker">{sizes.map(name=>
        <button key={name} aria-pressed={name===size} onClick={()=>setSize(name)}>{name}</button>
      )}</div>}
    {!hourly&&!rows.length&&<p>Waiting for inventory data.</p>}
    {!!rows.length&&<ScrollList key={size} className="rank-scroll" label={label}>
      {rows.map((a,i)=><div className="rank-row" key={a.name}>
        <span>{i+1}</span><Art account={a.index}/>{a.name}
        <b>{hourly?a.value+'/h':a.value}</b>
      </div>)}
    </ScrollList>}
  </section>
}

function PetRanks({selected,damage=false}){
  const sortedPets=pets.filter(p=>Number.isFinite(p.rap)).sort((a,b)=>b.rap-a.rap)
  const list=damage?pets.filter(p=>p.power).sort((a,b)=>b.power-a.power):sortedPets
  const rows=selected?list.filter(p=>p.player===selected):list
  const title=damage?'Pet Damage':'Pet RAP'
  return <section className="glass best-list">
    <h2><img src={damage?"/ps99/14968223807.png":"/ps99/15201636161.png"} alt=""/>{title}</h2>
    <p>Highest {damage?'damage':'RAP'} per pet · {selected??'All accounts'}</p>
    {!rows.length&&<p>Waiting for pet data.</p>}
    {!!rows.length&&<ScrollList key={selected} label={title} className="rank-scroll">{rows.map((p,i)=><div className="rank-row" key={[p.player,p.id,p.variant,p.level].join("/")}>
      <span>{i+1}</span><img src={p.src||'/ps99/14968191202.png'} alt=""/>
      <div>{p.name}<small>{p.player} · {p.size==='Damage'?p.variant:p.size}</small></div>
      {damage?<b className="amount">{p.power} DMG</b>:<Amount amount={p.rap}/>}
    </div>)}</ScrollList>}
  </section>
}

export function Statistics(){
  const [selected,select]=useState(null)
  const [{visible}]=useState(()=>getStats(readSettings()))
  const ranks=React.useMemo(getRanks,[pets])
  const totals=new Map()
  for(const account of profiles)for(const [key,n] of Object.entries(account.stats??{})){
    totals.set(key,(totals.get(key)??0)+n)
  }
  const enabled=boards.some(([id])=>visible[id])
  return <main className="boards">
    <div className="glass board-head">
      <h1><StatisticsIcon/>Statistics</h1>
      {!!totals.size&&<div className="account-stats">{Array.from(totals,([key,n])=>
        <span key={key}>{key} <b>{n.toLocaleString('en')}</b></span>)}</div>}
      <small>{players.length} accounts</small>
    </div>
    {visible.value&&<AccountValue accounts={ranks.rap} selected={selected} select={select}/>}
    {visible.rap&&<PetRanks selected={selected}/>}
    {visible.hourly&&<AccountRanks ranks={ranks} hourly/>}
    {visible.damage&&<PetRanks selected={selected} damage/>}
    {visible.leaderboard&&<AccountRanks ranks={ranks}/>}
    {!enabled&&<p className="glass board-head">Choose leaderboards in Setting → Statistics.</p>}
  </main>
}
