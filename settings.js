import {emptyRule,ruleFrom} from './catalog.js'

export const storageKey = 'ps99.track.preview.v1'
export function readSettings(){
  try{
    const data = JSON.parse(localStorage.getItem(storageKey))
    if(data?.flags && Array.isArray(data.pets) && data.pets.length && data.pets.every(row=>Array.isArray(row)||row?.cls!=null)) {
      data.pets=data.pets.map(ruleFrom)
      data.flags.Normal ??= !!data.flags['All Pets']
      return data
    }
  }catch{}
  return {flags:{},pets:[emptyRule()]}
}
