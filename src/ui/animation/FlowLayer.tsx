import { memo, useEffect, useMemo, useRef } from 'react'
import type { Highlight } from '../steps/highlight'
import { branchColor } from './colors'
import type { Flows, Track } from './flow'

/**
 * Dots one grid unit apart. Every track is a whole number of grid units long, so dots on joined
 * tracks carrying the same current line up and flow smoothly round corners and through parts.
 */
const SPACING = 1
/** Speed of the dots on the largest current, grid units per second. */
const MAX_SPEED = 3
/** Small but real currents still crawl rather than look stopped. */
const MIN_SPEED = 0.15

const points = (t: Track) => t.points.map((p) => `${p.x},${p.y}`).join(' ')

function emphasis(t: Track, highlight: Highlight | null): string {
  if (!highlight) return ''
  const lit = (t.componentId && highlight.ids.has(t.componentId)) || (t.wireId && highlight.ids.has(t.wireId))
  return lit ? 'lit' : 'dim'
}

/** Wire drawn in its branch's colour. Goes under the parts. */
export const FlowWires = memo(function FlowWires({ flows }: { flows: Flows }) {
  return (
    <g className="flow-wires">
      {flows.tracks.map((t) =>
        t.wireId && t.branch !== null ? (
          <polyline key={t.id} className="flow-wire" points={points(t)} stroke={branchColor(t.branch)} />
        ) : null,
      )}
    </g>
  )
})

interface DotsProps {
  readonly flows: Flows
  readonly playing: boolean
  readonly highlight: Highlight | null
}

/**
 * The moving dots: a dash pattern of zero-length round-capped dashes along each track. One
 * requestAnimationFrame loop shifts every track's dash offset; React only re-renders when the
 * circuit changes. No dots where no current flows.
 */
export const FlowDots = memo(function FlowDots({ flows, playing, highlight }: DotsProps) {
  const dots = useRef<(SVGPolylineElement | null)[]>([])
  const elapsed = useRef(0)
  const speeds = useMemo(
    () =>
      flows.tracks.map((t) =>
        t.current === 0 || flows.maxCurrent === 0 ? 0 : Math.max(MIN_SPEED, (MAX_SPEED * t.current) / flows.maxCurrent),
      ),
    [flows],
  )

  useEffect(() => {
    const draw = () => {
      speeds.forEach((speed, i) => {
        const el = dots.current[i]
        if (el) el.style.strokeDashoffset = String(-((speed * elapsed.current) % SPACING))
      })
    }
    draw()
    if (!playing) return
    let last = performance.now()
    let frame = requestAnimationFrame(function tick(now) {
      // Cap the step so a background tab doesn't make the dots jump when it comes back.
      elapsed.current += Math.min(0.1, Math.max(0, (now - last) / 1000))
      last = now
      draw()
      frame = requestAnimationFrame(tick)
    })
    return () => cancelAnimationFrame(frame)
  }, [speeds, playing])

  return (
    <g className="flow-dots">
      {flows.tracks.map((t, i) =>
        t.current > 0 ? (
          <polyline
            key={t.id}
            ref={(el) => {
              dots.current[i] = el
            }}
            className={`dots ${emphasis(t, highlight)}`}
            points={points(t)}
            stroke={branchColor(t.branch)}
          />
        ) : null,
      )}
    </g>
  )
})
