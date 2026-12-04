import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { defaultRegistry, type Analysis, type Netlist, type Point } from '../../core'
import { strings } from '../../i18n'
import { useEditor } from '../hooks'
import { branchColor } from '../animation/colors'
import { computeFlows, currentArrow } from '../animation/flow'
import { FlowDots, FlowWires } from '../animation/FlowLayer'
import type { Highlight } from '../steps/highlight'
import { editorStore } from '../store'
import { ComponentLabel, ComponentSymbol } from './ComponentView'
import { hitTest } from './hitTest'
import { junctionPoints, openTerminals } from './junctions'
import { fitCircuit, safeNetlist } from './fit'
import { measureTextEm } from './measure'
import { labelFontSize, layoutLabels } from './labels'
import { layoutNodeTags } from './nodeTags'
import { componentBounds, moveComponent, route } from './ops'
import { clampZoom, screenToWorld, snapToGrid, worldToScreen, zoomAround, type View } from './viewport'

const registry = defaultRegistry

/** How far a pointer must travel (px) before a press becomes a drag. */
const DRAG_THRESHOLD: Readonly<Record<string, number>> = { mouse: 4, pen: 6, touch: 10 }
/** How close (px) a pointer must be to grab a terminal or a wire. Fingers get more room. */
const HIT_RADIUS: Readonly<Record<string, number>> = { mouse: 10, pen: 14, touch: 22 }

type Axis = 'horizontal' | 'vertical'
type Tap = { readonly kind: 'component' | 'wire'; readonly id: string }

type Gesture =
  | { kind: 'pan'; pointerId: number; origin: Point; moved: boolean; startView: View; place: boolean }
  | { kind: 'move'; pointerId: number; origin: Point; moved: boolean; componentId: string; startWorld: Point; delta: Point }
  | { kind: 'wire'; pointerId: number; origin: Point; moved: boolean; start: Point; end: Point; axis: Axis | null; tap: Tap }
  | { kind: 'pinch'; startDistance: number; startMid: Point; startView: View }

interface CanvasProps {
  readonly analysis: Analysis
  readonly highlight: Highlight | null
  /** Keep solved voltages and currents off the labels (practice mode). */
  readonly hideResults?: boolean
}

export function Canvas({ analysis, highlight, hideResults = false }: CanvasProps) {
  const svgRef = useRef<SVGSVGElement>(null)
  const sizeRef = useRef({ width: 0, height: 0 })
  const [size, setSize] = useState({ width: 0, height: 0 })
  const circuit = useEditor((s) => s.circuit)
  const view = useEditor((s) => s.view)
  const selection = useEditor((s) => s.selection)
  const tool = useEditor((s) => s.tool)
  const fitRequest = useEditor((s) => s.fitRequest)
  const playing = useEditor((s) => s.playing)
  const [gesture, setGestureState] = useState<Gesture | null>(null)
  const gestureRef = useRef<Gesture | null>(null)
  const pointers = useRef(new Map<number, Point>())
  const [ghost, setGhost] = useState<Point | null>(null)

  const setGesture = (g: Gesture | null) => {
    gestureRef.current = g
    setGestureState(g)
  }

  // A part picked on a phone can end up under the selection bar: slide the view down to show it.
  useLayoutEffect(() => {
    if (selection?.kind !== 'component') return
    const svg = svgRef.current
    const bar = svg?.parentElement?.querySelector('.selection-bar')
    const { circuit, view, setView } = editorStore.getState()
    const c = circuit.components.find((x) => x.id === selection.id)
    const def = c && registry.get(c.type)
    if (!svg || !bar || !c || !def) return
    const top = worldToScreen({ x: 0, y: componentBounds(c, def).minY - 0.5 }, view).y
    const clear = bar.getBoundingClientRect().bottom - svg.getBoundingClientRect().top + 8
    if (top < clear) setView({ ...view, y: view.y + (clear - top) })
  }, [selection])

  // Track the canvas size.
  useEffect(() => {
    const el = svgRef.current
    if (!el) return
    const observer = new ResizeObserver(([entry]) => {
      sizeRef.current = { width: entry.contentRect.width, height: entry.contentRect.height }
      setSize(sizeRef.current)
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  // Fit the circuit to the canvas on first layout and whenever asked to.
  const hasSize = size.width > 0 && size.height > 0
  useEffect(() => {
    if (!hasSize) return
    const { circuit, setView } = editorStore.getState()
    const view = fitCircuit(circuit, registry, sizeRef.current, measureTextEm)
    if (view) setView(view)
  }, [fitRequest, hasSize])

  // Wheel: scroll to pan, pinch on a trackpad (or Ctrl/⌘ + wheel) to zoom.
  useEffect(() => {
    const el = svgRef.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const rect = el.getBoundingClientRect()
      const at = { x: e.clientX - rect.left, y: e.clientY - rect.top }
      const { view, setView } = editorStore.getState()
      // A mouse-wheel notch is ~100; trackpad pinches send small steps. Cap so a notch is ~1.6×.
      const step = Math.max(-50, Math.min(50, e.deltaY))
      if (e.ctrlKey || e.metaKey) setView(zoomAround(view, at, Math.exp(-step * 0.01)))
      else setView({ ...view, x: view.x - e.deltaX, y: view.y - e.deltaY })
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [])

  const localPoint = (e: { clientX: number; clientY: number }): Point => {
    const rect = (svgRef.current as SVGSVGElement).getBoundingClientRect()
    return { x: e.clientX - rect.left, y: e.clientY - rect.top }
  }

  function onPointerDown(e: ReactPointerEvent<SVGSVGElement>) {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    // Cancelling pointerdown stops the browser's compatibility mouse events, whose mousedown would
    // otherwise steal focus back from a value box we focus on tap. Blur any open box ourselves, so
    // tapping the canvas still applies what was typed.
    e.preventDefault()
    if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur()
    e.currentTarget.setPointerCapture(e.pointerId)
    const p = localPoint(e)
    pointers.current.set(e.pointerId, p)
    const { view, circuit, tool } = editorStore.getState()

    if (pointers.current.size === 2) {
      // A second finger turns whatever was happening into a pinch.
      const [a, b] = [...pointers.current.values()]
      setGesture({ kind: 'pinch', startDistance: Math.max(1, distance(a, b)), startMid: midpoint(a, b), startView: view })
      return
    }
    if (pointers.current.size > 2) return

    const base = { pointerId: e.pointerId, origin: p, moved: false }
    if (tool.kind === 'place') {
      setGesture({ ...base, kind: 'pan', startView: view, place: true })
      return
    }
    const world = screenToWorld(p, view)
    const hit = hitTest(circuit, registry, world, (HIT_RADIUS[e.pointerType] ?? 12) / view.zoom)
    if (hit?.kind === 'terminal') {
      const tap: Tap = { kind: 'component', id: hit.componentId }
      setGesture({ ...base, kind: 'wire', start: hit.point, end: hit.point, axis: null, tap })
    } else if (hit?.kind === 'component') {
      setGesture({ ...base, kind: 'move', componentId: hit.componentId, startWorld: world, delta: { x: 0, y: 0 } })
    } else if (hit?.kind === 'wire') {
      // Dragging from a wire starts a new branch from that point.
      const start = snapToGrid(hit.point)
      setGesture({ ...base, kind: 'wire', start, end: start, axis: null, tap: { kind: 'wire', id: hit.wireId } })
    } else {
      setGesture({ ...base, kind: 'pan', startView: view, place: false })
    }
  }

  function onPointerMove(e: ReactPointerEvent<SVGSVGElement>) {
    const p = localPoint(e)
    const { view, tool, setView } = editorStore.getState()
    if (!pointers.current.has(e.pointerId)) {
      if (tool.kind === 'place' && e.pointerType === 'mouse') setGhost(snapToGrid(screenToWorld(p, view)))
      return
    }
    pointers.current.set(e.pointerId, p)
    const g = gestureRef.current
    if (!g) return

    if (g.kind === 'pinch') {
      const [a, b] = [...pointers.current.values()]
      if (!a || !b) return
      const zoom = clampZoom(g.startView.zoom * (distance(a, b) / g.startDistance))
      const anchor = screenToWorld(g.startMid, g.startView)
      const m = midpoint(a, b)
      setView({ zoom, x: m.x - anchor.x * zoom, y: m.y - anchor.y * zoom })
      return
    }
    if (g.pointerId !== e.pointerId) return
    const dx = p.x - g.origin.x
    const dy = p.y - g.origin.y
    if (!g.moved && Math.hypot(dx, dy) <= (DRAG_THRESHOLD[e.pointerType] ?? 5)) return

    if (g.kind === 'pan') {
      setView({ ...g.startView, x: g.startView.x + dx, y: g.startView.y + dy })
      if (!g.moved) setGesture({ ...g, moved: true })
    } else if (g.kind === 'move') {
      const world = screenToWorld(p, view)
      const delta = { x: Math.round(world.x - g.startWorld.x), y: Math.round(world.y - g.startWorld.y) }
      if (!g.moved || delta.x !== g.delta.x || delta.y !== g.delta.y) setGesture({ ...g, moved: true, delta })
    } else {
      const end = snapToGrid(screenToWorld(p, view))
      const axis = g.axis ?? (Math.abs(dx) >= Math.abs(dy) ? 'horizontal' : 'vertical')
      if (!g.moved || end.x !== g.end.x || end.y !== g.end.y) setGesture({ ...g, moved: true, end, axis })
    }
  }

  function onPointerUp(e: ReactPointerEvent<SVGSVGElement>) {
    pointers.current.delete(e.pointerId)
    const g = gestureRef.current
    if (!g) return
    if (g.kind === 'pinch') {
      if (pointers.current.size === 0) setGesture(null)
      return
    }
    if (g.pointerId !== e.pointerId) return
    setGesture(null)
    const store = editorStore.getState()

    if (!g.moved) {
      // A tap.
      if (g.kind === 'pan') {
        if (g.place && store.tool.kind === 'place') {
          store.placeComponent(store.tool.type, snapToGrid(screenToWorld(g.origin, store.view)))
        } else {
          store.select(null)
        }
      } else if (g.kind === 'move') {
        store.select({ kind: 'component', id: g.componentId }, true)
      } else {
        store.select(g.tap, g.tap.kind === 'component')
      }
      return
    }
    if (g.kind === 'move') store.moveComponent(g.componentId, g.delta)
    if (g.kind === 'wire') store.addWire(route(g.start, g.end, g.axis ?? 'horizontal'))
  }

  function onPointerCancel(e: ReactPointerEvent<SVGSVGElement>) {
    pointers.current.delete(e.pointerId)
    if (pointers.current.size === 0) setGesture(null)
  }

  // While a part is being dragged, draw the circuit as it would be after the move.
  const moving = gesture?.kind === 'move' && gesture.moved ? gesture : null
  const shown = useMemo(
    () => (moving ? moveComponent(circuit, registry, moving.componentId, moving.delta) : circuit),
    [circuit, moving],
  )
  const netlist = useMemo<Netlist | null>(() => {
    if (shown === circuit && analysis.status !== 'empty' && analysis.netlist) return analysis.netlist
    return safeNetlist(shown, registry)
  }, [shown, circuit, analysis])
  const junctions = useMemo(() => (netlist ? junctionPoints(netlist, shown, registry) : []), [netlist, shown])
  const open = useMemo(() => (netlist ? openTerminals(netlist, shown, registry) : []), [netlist, shown])

  const faulty = analysis.status === 'error' ? new Set(analysis.error.componentIds) : null
  const results = analysis.status === 'solved' && !hideResults ? analysis.solution.components : null
  const fontSize = labelFontSize(view.zoom)
  // Node letters only once the drag is over: they belong to the solved circuit.
  const tags = useMemo(
    () => (netlist && !moving ? layoutNodeTags(netlist, shown, registry, fontSize * 0.8) : []),
    [netlist, moving, shown, fontSize],
  )
  // Where current flows, for the animation and the branch colours. Not while a part is moving.
  const flows = useMemo(
    () => (analysis.status === 'solved' && !moving ? computeFlows(analysis.netlist, circuit, registry, analysis.solution) : null),
    [analysis, moving, circuit],
  )
  const currentStyle = useMemo(() => {
    const styles = new Map<string, { arrow: string; color: string }>()
    if (!flows || analysis.status !== 'solved') return styles
    for (const t of flows.tracks) {
      if (!t.componentId) continue
      const c = circuit.components.find((x) => x.id === t.componentId)
      const def = c && registry.get(c.type)
      if (!c || !def) continue
      const current = t.current === 0 ? 0 : analysis.solution.components[c.id].current
      styles.set(c.id, { arrow: currentArrow(c, def, current), color: branchColor(t.branch) })
    }
    return styles
  }, [flows, analysis, circuit])
  // Text is measured at the size it is drawn; re-lay out when that size changes.
  const labelPx = Math.round(fontSize * view.zoom)
  const labels = useMemo(
    () =>
      layoutLabels(shown, registry, results, {
        fontSize,
        obstacles: tags.map((t) => t.box),
        currentStyle,
        measure: measureTextEm,
        zoom: labelPx / fontSize,
      }),
    [shown, results, fontSize, tags, currentStyle, labelPx],
  )
  const lit = highlight?.ids
  const state = (id: string) => (lit ? (lit.has(id) ? 'lit' : 'dim') : '')
  const topLeft = screenToWorld({ x: 0, y: 0 }, view)
  const bottomRight = screenToWorld({ x: size.width, y: size.height }, view)
  const wirePreview =
    gesture?.kind === 'wire' && gesture.moved ? route(gesture.start, gesture.end, gesture.axis ?? 'horizontal') : null
  // Where the wire being drawn will end, and whether it will connect to something there.
  const wireEnd = wirePreview && gesture?.kind === 'wire' ? gesture.end : null
  const wireEndConnects = wireEnd ? (hitTest(circuit, registry, wireEnd, 0.2)?.kind ?? 'component') !== 'component' : false
  const ghostDef = tool.kind === 'place' ? registry.get(tool.type) : undefined

  return (
    <svg
      ref={svgRef}
      className={`canvas${tool.kind === 'place' ? ' placing' : ''}${lit ? ' highlighting' : ''}`}
      role="application"
      aria-label={strings.editor.canvas}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      onPointerLeave={() => setGhost(null)}
    >
      <defs>
        <pattern id="grid-dots" width="1" height="1" patternUnits="userSpaceOnUse">
          <circle cx="0" cy="0" r={Math.min(0.07, 1.5 / view.zoom)} className="grid-dot" />
        </pattern>
      </defs>
      <g transform={`translate(${view.x} ${view.y}) scale(${view.zoom})`}>
        {view.zoom >= 10 && (
          <rect
            x={Math.floor(topLeft.x) - 1}
            y={Math.floor(topLeft.y) - 1}
            width={Math.ceil(bottomRight.x - topLeft.x) + 2}
            height={Math.ceil(bottomRight.y - topLeft.y) + 2}
            fill="url(#grid-dots)"
          />
        )}
        <g>
          {shown.wires.map((w) => (
            <polyline
              key={w.id}
              points={w.points.map((p) => `${p.x},${p.y}`).join(' ')}
              className={`wire${selection?.kind === 'wire' && selection.id === w.id ? ' selected' : ''} ${state(w.id)}`}
              data-id={w.id}
            />
          ))}
        </g>
        {flows && <FlowWires flows={flows} />}
        <g>
          {junctions.map((p) => (
            <circle key={`${p.x},${p.y}`} cx={p.x} cy={p.y} r={0.17} className="junction" />
          ))}
        </g>
        <g>
          {shown.components.map((c) => {
            const def = registry.get(c.type)
            if (!def) return null
            return (
              <ComponentSymbol
                key={c.id}
                component={c}
                def={def}
                selected={selection?.kind === 'component' && selection.id === c.id}
                faulty={faulty?.has(c.id) ?? false}
                emphasis={state(c.id)}
              />
            )
          })}
        </g>
        {flows && <FlowDots flows={flows} playing={playing} highlight={highlight} />}
        <g>
          {open.map((p) => (
            <circle key={`${p.x},${p.y}`} cx={p.x} cy={p.y} r={0.16} className="open-terminal" />
          ))}
        </g>
        <g>
          {tags.map((t) => (
            <g
              key={t.node}
              className={`node-tag${highlight ? (highlight.nodes.has(t.node) ? ' lit' : ' dim') : ''}`}
              data-node={t.name}
            >
              <circle cx={t.x} cy={t.y} r={t.radius} />
              <text x={t.x} y={t.y} fontSize={t.radius * 1.25} textAnchor="middle" dominantBaseline="central">
                {t.name}
              </text>
            </g>
          ))}
        </g>
        {wirePreview && (
          <polyline points={wirePreview.map((p) => `${p.x},${p.y}`).join(' ')} className="wire preview" />
        )}
        {wirePreview && gesture?.kind === 'wire' && <circle cx={gesture.start.x} cy={gesture.start.y} r={0.3} className="snap" />}
        {wireEnd && (
          <circle cx={wireEnd.x} cy={wireEnd.y} r={wireEndConnects ? 0.45 : 0.22} className={`snap${wireEndConnects ? ' connects' : ''}`} />
        )}
        {ghost && ghostDef && (
          <g className="ghost">
            <ComponentSymbol
              component={{ id: 'ghost', type: ghostDef.type, params: {}, position: ghost, rotation: 0 }}
              def={ghostDef}
              selected={false}
              faulty={false}
              emphasis=""
            />
          </g>
        )}
      </g>
      {/* Labels sit in their own unscaled layer so their text is drawn at real pixel sizes. */}
      <g transform={`translate(${view.x} ${view.y})`}>
        {[...labels.values()].map((layout) => (
          <ComponentLabel
            key={layout.componentId}
            layout={layout}
            fontSize={fontSize}
            zoom={view.zoom}
            emphasis={state(layout.componentId)}
          />
        ))}
      </g>
    </svg>
  )
}

function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y)
}

function midpoint(a: Point, b: Point): Point {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
}
