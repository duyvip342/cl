import React,{useEffect,useRef} from 'react'


// Touch scrolling keeps the platform's own momentum. Smooth wheel steps
// with a critically damped spring, independent of the display refresh rate.
export function useMomentumScroll(ref) {
  useEffect(()=>{
    const el=ref?.current ?? document.scrollingElement
    const source=ref ? el : window
    let frame=0,position=0,target=0,speed=0,last=0
    function stop(){
      cancelAnimationFrame(frame)
      speed=frame=0
    }
    function tick(now){
      const dt=Math.min(Math.max(now-last,0),64)/1000
      last=now
      const max=el.scrollHeight-el.clientHeight
      target=Math.min(target,max)
      const rate=ref ? 14 : 12, decay=Math.exp(-rate*dt)
      const offset=position-target
      const impulse=speed+rate*offset
      position=target+(offset+impulse*dt)*decay
      speed=(speed-rate*impulse*dt)*decay
      if(Math.abs(position-target)<0.4 && Math.abs(speed)<8){
        el.scrollTop=target
        stop()
      }else{
        el.scrollTop=position
        frame=requestAnimationFrame(tick)
      }
    }
    function wheel(event){
      // Leave nested lists in control even at their scroll boundaries.
      if(!ref && event.target.closest?.('.scroll-list')){
        stop()
        return
      }
      const max=el.scrollHeight-el.clientHeight
      if(!max || event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey ||
        !event.deltaY || !event.cancelable){
        stop()
        return
      }
      event.preventDefault()
      const unit=[1,18,el.clientHeight][event.deltaMode]||1
      const delta=event.deltaY*unit
      if(!frame){
        position=target=el.scrollTop
        last=performance.now()
        frame=requestAnimationFrame(tick)
      }
      if(speed*delta<0){
        target=position
        speed*=0.15
      }
      target=Math.min(max,Math.max(0,target+delta))
    }
    source.addEventListener('wheel',wheel,{passive:false})
    const interrupt=['pointerdown','keydown','focusin','resize','touchstart']
    interrupt.forEach(name=>source.addEventListener(name,stop))
    return ()=>{
      stop()
      source.removeEventListener('wheel',wheel)
      interrupt.forEach(name=>source.removeEventListener(name,stop))
    }
  },[ref])
}

export function ScrollList({label,children,className=''}) {
  const ref=useRef(null)
  useMomentumScroll(ref)
  return <div ref={ref} className={'scroll-list '+className} tabIndex={0} role="region" aria-label={label}>{children}</div>
}
