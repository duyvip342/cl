import React, {useState} from 'react'
import {ChevronDown} from 'lucide-react'
import {Art,GearIcon,Badge,StatisticsIcon} from './Art'
import './track.css'
import {Switch,StatsSettings,SupplySettings,Rules} from './Controls'
import {titles} from './metrics'
import {readSettings,storageKey} from './settings'

const options = ['Gargantuan','Titanic','Huge','Best Damage','Normal','Custom Pet']
function SettingPage(){
  const [data,setData]=useState(readSettings)
  const [tab,setTab]=useState('Track')
  const [type,setType]=useState(0)
  const [warning,setWarning]=useState(false)
  const {flags,pets}=data
  function update(change){
    const next={...data,...change}
    setData(next)
    try{localStorage.setItem(storageKey,JSON.stringify(next));setWarning(false)}
    catch{setWarning(true)}
  }
  return <>
    <div className="settings-tabs">{['Track','Statistics'].map(name=><button key={name} aria-pressed={tab===name} onClick={()=>setTab(name)}>{name==='Statistics'?<StatisticsIcon/>:<Art kind={0}/>}{name}</button>)}</div>
    <div className="settings-title">
      <h1 className="page-title"><GearIcon/>Setting!</h1>
      <span>Saved on <b>this device</b> only.</span>
    </div>
    <main className="glass track-card">
      {tab==='Statistics'?<StatsSettings data={data} update={update}/>:<>
        <div className="track-nav">{[0,2,3,1].map(i=>
          <button key={i} className="category" aria-expanded={type===i} onClick={()=>setType(type===i?null:i)}>
            <Art kind={i}/>{titles[i]}<ChevronDown/>
          </button>)}</div>
        {type===0&&<div id="pet-options">
            {options.map(name=><Switch key={name} on={!!flags[name]}
              change={on=>update({flags:{...flags,[name]:on}})}>
              <Badge name={name}/>{name}
            </Switch>)}
            {flags['Custom Pet']&&<Rules type={0} rows={pets} save={next=>update({pets:next})}/>}
        </div>}
        {type>0&&<SupplySettings type={type} config={data.supplies?.[type]}
          save={config=>update({supplies:{...data.supplies,[type]:config}})}/>}
      </>}
      {warning&&<p role="status">Local storage unavailable</p>}
    </main>
  </>
}
export default SettingPage
