import React from 'react'
import {profiles} from './catalog'

// PS99 thumbnails from BIG Games. Navigation PNGs from https://everline.dev/game/navigation/
const items = ['/ps99/14968191202.png', '/everline/inventory.png', '/ps99/15057347575.png', '/ps99/15057348192.png']

export function Art({kind, account}) {
  const src = account == null ? items[kind] : profiles[account]?.avatar || '/everline/players.png'
  return <img className="ps99" src={src} alt="" draggable={false}/>
}

export function InventoryIcon(){
  return <img className="tab-art" src="/everline/inventory.png" alt="" draggable={false}/>
}
export function GearIcon(){
  return <img className="tab-art" src="/everline/settings.png" alt="" draggable={false}/>
}

export function StatisticsIcon(){
  return <img className="tab-art" src="/everline/icons-crown.png" alt=""/>
}
export function Badge({name}){
  return ['Huge','Titanic','Gargantuan'].includes(name)?<img className="size-badge" src={'/everline/badges-'+name+'.png'} alt=""/>:null
}
