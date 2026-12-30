import React from 'react'
import {Plus,Trash2} from 'lucide-react'
import {emptyRule,validRule,inventory,matchesRule} from './catalog'
import {getStats,boards,supplyRules} from './metrics'

function RuleEditor({rule,change,remove,label,type,pet=false}){
  const examples=[['Huge','Floppa'],['Gift Bag','Large Gift Bag'],['Potion','Coins'],['Enchant','Strong Pets']]
  const [cls,name]=examples[type]||examples[2]
  const levels=rule.levels
  const patch=fields=>change({...rule,legacyId:undefined,...fields})
  const inScope=inventory[type].filter(row=>matchesRule(row,rule))
  const preview=inScope[0]
  return <div className="rule-editor" role="group" aria-label={label}>
    <div className="rule-top">
      {preview?.src&&<img src={preview.src} alt=""/>}
      <strong>{label}</strong>
      <small aria-live="polite">{!validRule(rule)?'Enter a class':!inventory[type].length?'Waiting for data':preview?
        new Set(inScope.map(p=>p.name)).size+' matched':'No matches'}</small>
      {remove&&<button aria-label={'Remove '+label} onClick={remove}><Trash2/></button>}
    </div>
    <div className="rule-fields">
      <label>Class *<input required placeholder={rule.legacyId||cls} value={rule.cls} onChange={e=>patch({cls:e.target.value})}/></label>
      <label>Name<input placeholder={name} value={rule.name} onChange={e=>patch({name:e.target.value})}/></label>
      {pet&&<label>Rarities<input placeholder="Basic, Rare" value={rule.rarity} onChange={e=>patch({rarity:e.target.value})}/></label>}
    </div>
    <div className="level-fields">
      {levels.map((level,i)=><label key={i}>Level {i+1}
        <span><input aria-label={'Level '+(i+1)} value={level} placeholder="Any" onChange={e=>patch({levels:levels.map((old,j)=>j===i?e.target.value:old)})}/>
        {levels.length>1&&<button aria-label={'Remove level '+(i+1)} onClick={()=>patch({levels:levels.filter((_,j)=>j!==i)})}><Trash2/></button>}</span>
      </label>)}
      <button onClick={()=>patch({levels:[...levels,'']})}><Plus/>Level</button>
    </div>
  </div>
}

export function Rules({type,rows,save}){
  return <div className="rules">
    <p>Enter a class to include every match. Name and levels are optional. Use 1, 2 or I, II for tiers.</p>
    {rows.map((rule,i)=><RuleEditor key={i} label={(type===0?'Pet ':'Filter ')+(i+1)} type={type} rule={rule} pet={type===0}
      change={next=>save(rows.map((r,j)=>j===i?next:r))}
      remove={rows.length>1?()=>save(rows.filter((_,j)=>i!==j)):null}/>)}
    <button className="add-pet" onClick={()=>save([...rows,emptyRule()])}><Plus/>{type===0?'Add pet':'Add filter'}</button>
  </div>
}

export function Switch({children,on,change}){
  return <button className="toggle-row" role="switch" aria-checked={on} onClick={()=>change(!on)}>
    <span className="track-label">{children}</span>
    <span aria-hidden="true" className="switch-track"><span>{on?'On':'Off'}</span></span>
  </button>
}

export function SupplySettings({type,config={},save}){
  const custom=!!config.custom
  const rules=supplyRules(config)
  return <section className="supply-settings">
    <div className="chip-line">{['All','Custom'].map((label,i)=>
      <button key={label} aria-pressed={custom===!!i} onClick={()=>save({rules,custom:!!i})}>{label}</button>)}</div>
    {custom&&<Rules type={type} rows={rules} save={next=>save({custom,rules:next})}/>}
  </section>
}

export function StatsSettings({data,update}){
  const stats=getStats(data)
  function toggle(id,on){
    update({stats:{...stats,visible:{...stats.visible,[id]:on}}})
  }
  return <div className="stats-settings">
    {boards.map(([id,name,src])=><Switch key={id} on={stats.visible[id]} change={on=>toggle(id,on)}>
      <img src={src} alt=""/>{name}
    </Switch>)}
  </div>
}
