import React from 'react'
import {X} from 'lucide-react'

export function Dialog({title,close,children,busy=false}){
  const ref=React.useRef(null)
  const id=React.useId()
  React.useEffect(()=>{
    const dialog=ref.current
    dialog.showModal()
    return ()=>dialog.close()
  },[])
  return <dialog ref={ref} className="dashboard-dialog" aria-labelledby={id}
    onCancel={event=>{event.preventDefault();if(!busy)close()}}>
    <div className="dialog-heading"><h2 id={id}>{title}</h2>
      <button aria-label="Close" disabled={busy} onClick={close}><X/></button>
    </div>
    {children}
  </dialog>
}
