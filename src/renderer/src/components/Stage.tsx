import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { Device } from '@shared/device'
import { zoneRects, type Box, type LayoutNode, type Rect } from '@shared/layout'

interface Props {
  // The open devices of each page.
  pages: Device[][]
  page: number
  onPage: (page: number) => void
  // The slide bar was let go on the page it started from.
  onStay: () => void
  arrange: (count: number, box: Box) => LayoutNode
  renderTile: (device: Device) => React.JSX.Element
}

export const placed = ({ x, y, w, h }: Rect): React.CSSProperties => ({
  left: `${x * 100}%`,
  top: `${y * 100}%`,
  width: `${w * 100}%`,
  height: `${h * 100}%`
})

// The pages of terminals, side by side on a strip that slides. Each page fills
// the space with its own number of terminals. Only the pages in view and their
// neighbors are mounted.
export function Stage({ pages, page, onPage, onStay, arrange, renderTile }: Props): React.JSX.Element {
  const ref = useRef<HTMLDivElement>(null)
  const [box, setBox] = useState<Box | null>(null)
  // Where the slide bar is while it is being dragged, between two pages.
  const [drag, setDrag] = useState<number | null>(null)
  const position = Math.min(drag ?? page, pages.length - 1)

  // The whole workspace, so that the slide bar coming or going doesn't count.
  useLayoutEffect(() => {
    const workspace = ref.current?.closest('.workspace')
    if (!workspace) return
    const measure = (): void => setBox({ width: workspace.clientWidth, height: workspace.clientHeight })
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(workspace)
    return () => observer.disconnect()
  }, [])

  // One page slides; a longer way would only show empty pages going by.
  const shown = useRef(position)
  const slides = drag === null && Math.abs(position - shown.current) <= 1
  useEffect(() => {
    shown.current = position
  }, [position])

  const letGo = (): void => {
    if (drag === null) return
    const target = Math.round(drag)
    setDrag(null)
    if (target === page) onStay()
    else onPage(target)
  }
  const onKeyDown = (e: React.KeyboardEvent): void => {
    const target = { ArrowLeft: page - 1, ArrowRight: page + 1, Home: 0, End: pages.length - 1 }[e.key]
    if (target === undefined) return
    e.preventDefault()
    if (target >= 0 && target < pages.length && target !== page) onPage(target)
  }

  return (
    <>
      <div className="stage" ref={ref}>
        <div className={`strip${slides ? ' slides' : ''}`} style={{ transform: `translateX(${-position * 100}%)` }}>
          {box &&
            pages.map((devices, i) => {
              if (Math.abs(i - position) > 1) return null
              const rects = zoneRects(arrange(devices.length, box))
              return (
                <div key={i} className="page" style={{ left: `${i * 100}%` }} inert={i !== page}>
                  <div className="zones">
                    {devices.map((d, k) => (
                      <div key={d.id} className="zone" style={placed(rects[k])}>
                        {renderTile(d)}
                      </div>
                    ))}
                  </div>
                </div>
              )
            })}
        </div>
      </div>
      {pages.length > 1 && (
        <input
          type="range"
          className="slide-bar"
          style={{ '--pages': pages.length } as React.CSSProperties}
          min={0}
          max={pages.length - 1}
          step="any"
          value={position}
          onChange={(e) => setDrag(Number(e.target.value))}
          onPointerUp={letGo}
          onPointerCancel={() => setDrag(null)}
          onBlur={letGo}
          onKeyDown={onKeyDown}
          aria-label="Page"
          aria-valuetext={`Page ${Math.round(position) + 1} of ${pages.length}`}
          title="Drag to move between pages, or scroll with Shift held"
        />
      )}
    </>
  )
}
