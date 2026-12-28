import { useEffect, useRef, useState } from 'react'
import { creatorGoodbye, creatorGreeting } from '@shared/creator'
import { creatorShortcut } from '@shared/keys'
import { maskFrames, stage, type Direction } from '../creator/front'
import { Scene, TIMING, veilColor } from '../creator/scene'
import { collectText, pairBackgrounds } from '../creator/textPatches'

interface Props {
  direction: Direction
  // Puts the other look on the page. Called once.
  onSwitch: () => Promise<void>
  onDone: () => void
}

const MODIFIERS = new Set(['Control', 'Alt', 'Shift', 'Meta', 'AltGraph'])
// With less motion: the message, then the other look, with nothing moving.
const STILL_MS = 1800

// The way into and out of the creator theme: the app dims, a message decrypts,
// and a thin fog of code carries the other look across. The browser keeps a
// picture of the old look while the new one is already live underneath (a view
// transition), and both are masked along the fog's edge.
//
// A key or click ends it at once, on the look it was heading for. That key is
// kept from the terminals, which can't be seen well behind it.
export function CreatorTransition({ direction, onSwitch, onDone }: Props): React.JSX.Element {
  const [message] = useState(() => (direction === 'on' ? creatorGreeting : creatorGoodbye)(Math.random()))
  const veil = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const calls = useRef({ onSwitch, onDone })
  calls.current = { onSwitch, onDone }

  useEffect(() => {
    const timing = TIMING[direction]
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let size = stage(window.innerWidth, window.innerHeight)
    const c = canvas.current!.getContext('2d')!
    const fitCanvas = (): void => {
      const ratio = window.devicePixelRatio
      // Setting the size also clears the scale.
      canvas.current!.width = size.width * ratio
      canvas.current!.height = size.height * ratio
      c.scale(ratio, ratio)
    }
    fitCanvas()
    const scene = new Scene(c, size, direction, message)
    const root = document.documentElement

    let over = false
    let switched = false
    let frame = 0
    let transition: ViewTransition | null = null
    let crossing: Animation | null = null

    const switchLook = (): Promise<void> => {
      if (switched) return Promise.resolve()
      switched = true
      return calls.current.onSwitch()
    }
    const finish = (): void => {
      if (over) return
      over = true
      void switchLook()
      calls.current.onDone()
    }

    const cross = async (): Promise<void> => {
      const shell = document.querySelector<HTMLElement>('.shell')!
      scene.leaving = collectText(shell)
      root.dataset.creatorFog = direction
      transition = document.startViewTransition(async () => {
        await switchLook()
        scene.arriving = collectText(shell)
        pairBackgrounds(scene.leaving, scene.arriving)
      })
      // Ends with the crossing, or early if the window is resized.
      transition.finished.then(finish, finish)
      await transition.ready
      if (over) return
      const options = { duration: timing.cross, fill: 'both' as const }
      crossing = root.animate(maskFrames(direction, size, direction === 'on' ? 'reveal' : 'cover'), {
        ...options,
        pseudoElement: `::view-transition-${direction === 'on' ? 'new' : 'old'}(root)`
      })
      veil.current?.animate(maskFrames(direction, size, 'cover'), options)
    }

    const start = performance.now()
    let crossStarted = false
    const tick = (now: number): void => {
      const t = Math.min(now - start, timing.fog)
      if (still) {
        scene.draw(timing.fog - 1, 0)
        if (now - start > STILL_MS) return finish()
      } else {
        const crossed = Number(crossing?.currentTime ?? 0)
        scene.draw(t + crossed, crossed / timing.cross)
        if (t === timing.fog && !crossStarted) {
          crossStarted = true
          cross().catch(finish)
        }
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)

    const onKey = (e: KeyboardEvent): void => {
      if (creatorShortcut(e) || MODIFIERS.has(e.key)) return
      e.preventDefault()
      e.stopPropagation()
      if (!e.repeat) finish()
    }
    const onMouse = (e: MouseEvent): void => {
      // The terminal keeps the focus.
      e.preventDefault()
      e.stopPropagation()
      finish()
    }
    // The message keeps fitting the window. Once the fog moves, resizing ends the
    // transition anyway.
    const onResize = (): void => {
      if (crossStarted) return
      size = stage(window.innerWidth, window.innerHeight)
      scene.stage = size
      fitCanvas()
    }
    window.addEventListener('resize', onResize)
    window.addEventListener('keydown', onKey, true)
    window.addEventListener('mousedown', onMouse, true)
    return () => {
      over = true
      cancelAnimationFrame(frame)
      window.removeEventListener('resize', onResize)
      window.removeEventListener('keydown', onKey, true)
      window.removeEventListener('mousedown', onMouse, true)
      transition?.skipTransition()
      delete root.dataset.creatorFog
    }
  }, [])

  return (
    <div className="creator-scene">
      <div ref={veil} className="veil" style={{ background: veilColor(direction) }} />
      <canvas ref={canvas} aria-hidden="true" />
      <p role="status">{message}</p>
    </div>
  )
}
