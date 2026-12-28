import { useEffect, useRef, useState } from 'react'
import { PageWheel, pagingDelta } from '@shared/wheel'

// Turns wheel movement over an element into page steps. `step` says whether
// there was anything to turn; if not, the wheel does what it would without us.
// Returns a ref callback, since the element comes and goes.
export function usePageWheel(step: (delta: number) => boolean): (el: HTMLElement | null) => void {
  const [target, setTarget] = useState<HTMLElement | null>(null)
  const latest = useRef(step)
  latest.current = step

  useEffect(() => {
    if (!target) return
    const wheel = new PageWheel()
    const onWheel = (e: WheelEvent): void => {
      const delta = pagingDelta(e, !!(e.target as Element).closest('.screen'))
      if (delta === 0) return
      const steps = wheel.push(delta, e.timeStamp)
      if (steps !== 0 && !latest.current(steps)) return
      // Before the terminal sees it, which would scroll or report it.
      e.preventDefault()
      e.stopPropagation()
    }
    target.addEventListener('wheel', onWheel, { capture: true, passive: false })
    return () => target.removeEventListener('wheel', onWheel, { capture: true })
  }, [target])

  return setTarget
}
