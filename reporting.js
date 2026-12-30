const groups=['Pet','Item','Potion','Enchant']
const text=v=>typeof v==='string'&&v.trim().length>0&&v.length<=120
export function captureReport(input,previous,acc,now,check){
  acc.groupReceivedAt={...previous?.groupReceivedAt}
  if(input.items!==undefined){for(const name of groups)acc.groupReceivedAt[name]=now}
  else if(input.groups!==undefined){for(const name of Object.keys(input.groups))if(groups.includes(name))acc.groupReceivedAt[name]=now}
  if(input.tracking!==undefined){
    const t=input.tracking
    check(t&&typeof t==='object'&&!Array.isArray(t),'Invalid tracking settings')
    check(Number.isFinite(t.intervalSeconds)&&t.intervalSeconds>0&&t.intervalSeconds<=86400,'Invalid report interval')
    check(t.groups&&typeof t.groups==='object'&&!Array.isArray(t.groups),'Invalid tracking groups')
    const selected={}
    for(const name of groups){
      const group=t.groups[name]
      if(group===undefined)continue
      check(group&&typeof group.enabled==='boolean','Invalid group switch')
      if(!group.enabled){selected[name]={enabled:false,rules:[]};continue}
      check(Array.isArray(group.rules)&&group.rules.length>0&&group.rules.length<=128,'Enabled group needs rules')
      selected[name]={enabled:true,rules:group.rules.map(rule=>{
        check(rule&&text(rule.class)&&text(rule.name),'Class and name are required')
        if(name==='Pet'){
          const r=rule.rarities
          check(text(r)||(Array.isArray(r)&&r.length>0&&r.length<=16&&r.every(text)),'Pet rarities are required')
          return {class:rule.class.trim(),name:rule.name.trim(),rarities:r}
        }
        const level=rule.level
        const valid=x=>x==='all'||Number.isSafeInteger(x)&&x>=1&&x<=1000
        check(valid(level)||(Array.isArray(level)&&level.length>0&&level.length<=64&&level.every(valid)),'Item level or all is required')
        return {class:rule.class.trim(),name:rule.name.trim(),level}
      })}
    }
    acc.tracking={intervalSeconds:t.intervalSeconds,groups:selected}
  }
  if(previous?.receivedAt&&now>previous.receivedAt)acc.reportIntervalSeconds=(now-previous.receivedAt)/1000
}
export function reportPresence(acc,now=Date.now()){
  const measured=Number.isFinite(acc.reportIntervalSeconds)&&acc.reportIntervalSeconds>0?acc.reportIntervalSeconds:null
  const planned=acc.tracking?.intervalSeconds
  const expected=measured||(Number.isFinite(planned)&&planned>0?planned:null)
  const deadline=expected&&acc.receivedAt?acc.receivedAt+expected*2000:null
  return {...acc,reportIntervalSeconds:measured,expectedIntervalSeconds:expected,
    presenceMeasured:measured!==null,offlineAt:deadline,online:deadline===null?null:now<deadline}
}
