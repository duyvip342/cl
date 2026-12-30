import test from 'node:test'
import assert from 'node:assert/strict'
import {captureReport,reportPresence} from './reporting.js'
import {matchesRule,ruleFrom,stacks} from './catalog.js'
import {rankAccounts} from './metrics.js'
const check=(value,message)=>assert.ok(value,message)
test('two observed receipts define cadence, exactly two missed intervals goes offline',()=>{
  const first={receivedAt:1000}
  captureReport({tracking:{intervalSeconds:180,groups:{Pet:{enabled:true,rules:[{class:'Exclusive',name:'Huge',rarities:'all'}]},Enchant:{enabled:false}}}},undefined,first,1000,check)
  assert.equal(reportPresence(first,1001).presenceMeasured,false)
  const second={...first,receivedAt:181000}
  captureReport({},first,second,181000,check)
  assert.equal(second.reportIntervalSeconds,180)
  assert.equal(reportPresence(second,540999).online,true)
  assert.equal(reportPresence(second,541000).online,false)
  const third={...second,receivedAt:421000}
  captureReport({},second,third,421000,check)
  assert.equal(third.reportIntervalSeconds,240)
  assert.equal(reportPresence(third,900999).online,true)
})
test('different pet IDs and sizes sharing an icon never merge; same ID stacks across accounts',()=>{
  const base={type:'Pet',sourceClass:'Pet',name:'Cat',id:'14968191202',variant:'Normal',rarity:'Exclusive'}
  const result=stacks([
    {...base,player:'A',itemId:'Huge Cat',size:'Huge',qty:10},
    {...base,player:'M',itemId:'Huge Cat',size:'Huge',qty:2},
    {...base,player:'M',itemId:'Titanic Cat',size:'Titanic',qty:3},
  ])
  assert.equal(result.length,2)
  assert.equal(result.find(r=>r.size==='Huge').qty,12)
  assert.deepEqual([...result.find(r=>r.size==='Huge').ownerQuantities],[['A',10],['M',2]])
  assert.equal(result.find(r=>r.size==='Titanic').qty,3)
})
test('enabled fields strict, disabled fields blank allowed, web filters independently',()=>{
  assert.throws(()=>captureReport({tracking:{intervalSeconds:180,groups:{Pet:{enabled:true,rules:[{class:'Exclusive',name:'Huge',rarities:''}]}}}},undefined,{},1,check))
  assert.throws(()=>captureReport({tracking:{intervalSeconds:180,groups:{Potion:{enabled:true,rules:[{class:'Potion',name:'Coins',level:''}]}}}},undefined,{},1,check))
  captureReport({tracking:{intervalSeconds:180,groups:{Potion:{enabled:false}}}},undefined,{},1,check)
  const pet={type:'Pet',sourceClass:'Pet',category:'Exclusive',size:'Huge',variant:'Shiny Rainbow',name:'Cat',rarity:'Exclusive'}
  assert.equal(matchesRule(pet,ruleFrom({cls:'Exclusive',name:'Huge',rarity:'all'})),true)
  assert.equal(matchesRule(pet,ruleFrom({cls:'Exclusive',name:'Huge',rarity:'Golden'})),false)
  assert.equal(matchesRule({type:'Potion',name:'Coins',level:3},ruleFrom({cls:'Potion',name:'Coins',levels:['all']})),true)
})
test('unreported pet inventory is not represented as a measured zero',()=>{
  const accounts=[{name:'Unknown',items:[]},{name:'Empty',items:[],groupReceivedAt:{Pet:1}},{name:'Known',items:[{type:'Pet'}]}]
  const rows=[{player:'Known',size:'Huge',qty:3}]
  assert.deepEqual(rankAccounts(accounts,rows,'Huge').map(row=>[row.name,row.value]),[['Known',3],['Empty',0]])
  const acc={receivedAt:1000}
  captureReport({groups:{Potion:[]}},undefined,acc,1000,check)
  assert.deepEqual(acc.groupReceivedAt,{Potion:1000})
  const full={receivedAt:2000}
  captureReport({items:[]},acc,full,2000,check)
  assert.deepEqual(full.groupReceivedAt,{Pet:2000,Item:2000,Potion:2000,Enchant:2000})
})
