import React, {useState} from 'react'
import {createRoot} from 'react-dom/client'
import '@fontsource/fredoka/latin-600.css'
import '@fontsource/fredoka/latin-700.css'
import {InventoryIcon,StatisticsIcon,GearIcon} from './Art'
import {Accounts,Person} from './Accounts'
import './style.css'
import './workspace.css'
import SettingPage from './SettingPage'

import {Inventory} from './Inventory'
import {Statistics} from './Statistics'
import {profiles,players,loadProfiles} from './catalog'
import {useMomentumScroll} from './ScrollList'

const tabs = ['Inventory','Statistics','Account','Setting']
const icons = [InventoryIcon,StatisticsIcon,Person,GearIcon]

function App(){
  useMomentumScroll()
  const [status,setStatus]=useState(import.meta.env.DEV?'':'Connecting…')
  const [,render]=React.useReducer(n=>n+1,0)
  const [syncKey,restartSync]=useState(0)
  const epoch=React.useRef(0)
  React.useEffect(()=>{
    if(import.meta.env.DEV)return
    let timer,etag,closed=false
    const controller=new AbortController()
    async function sync(){
      const generation=epoch.current
      try{
        const res=await fetch('/api/state',{signal:controller.signal,headers:etag?{'If-None-Match':etag}:{}})
        if(res.status!==304){
          if(!res.ok)throw Error()
          const rows=await res.json()
          if(closed||generation!==epoch.current)return
          loadProfiles(rows)
          etag=res.headers.get('etag')
          render()
        }
        setStatus('')
      }catch{if(!closed)setStatus('Connection interrupted · Retrying…')}
      finally{if(!closed)timer=setTimeout(sync,5000)}
    }
    sync()
    return ()=>{closed=true;clearTimeout(timer);controller.abort()}
  },[syncKey])
  const [page,go] = useState(0)
  const [selected,pickPlayers] = useState([])
  const [account,pick] = useState(null)
  const accountIndex=Math.max(0,players.indexOf(account))
  async function deleteAccount(name){
    const res=await fetch('/api/accounts/'+encodeURIComponent(name),{method:'DELETE'})
    if(!res.ok)throw Error('Delete failed')
    epoch.current++
    loadProfiles(profiles.filter(p=>p.name!==name))
    pickPlayers(previous=>previous.filter(p=>p!==name))
    pick(previous=>previous===name?null:previous)
    render();restartSync(n=>n+1)
  }
  React.useLayoutEffect(()=>{
    document.title=tabs[page]
    window.scrollTo(0,0)
  },[page])
  return <>
    <header><nav aria-label="Main">{tabs.map((name,i)=>{
      const Icon=icons[i]
      return <button key={name} onClick={()=>go(i)} aria-pressed={page===i}><Icon/>{name}</button>
    })}</nav></header>
    {status&&<div role="status">{status}</div>}
    {page===0 && <Inventory selected={selected.filter(name=>players.includes(name))} pick={pickPlayers} openAccount={name=>{pick(name);go(2)}}/>}
    {page===1 && <Statistics/>}
    {page===2 && <Accounts deleteAccount={deleteAccount} openInventory={()=>{const name=players[accountIndex];pickPlayers(name?[name]:[]);go(0)}} index={accountIndex} pick={i=>pick(players[i])}/>}
    {page===3 && <SettingPage/>}
  </>
}
createRoot(document.getElementById('root')).render(<App/>)
