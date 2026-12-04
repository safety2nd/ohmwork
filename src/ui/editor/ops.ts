/**
 * Pure edits on the circuit. Every function returns a new circuit and leaves the old one alone,
 * so undo is a matter of keeping old circuits.
 */
import { pointKey, toWorld, type Circuit, type ComponentDef, type ComponentInstance, type Point, type Registry, type Rotation, type Wire } from '../../core'
import { unionBounds, type Bounds } from './viewport'

/** The smallest unused designator with this prefix: R1, R2, … (gaps are reused). */
export function nextId(existing: Iterable<string>, prefix: string): string {
  const used = new Set(existing)
  for (let n = 1; ; n++) if (!used.has(`${prefix}${n}`)) return `${prefix}${n}`
}

export function addComponent(
  circuit: Circuit,
  def: ComponentDef,
  position: Point,
  rotation: Rotation = 0,
): { circuit: Circuit; id: string } {
  const id = nextId(
    circuit.components.map((c) => c.id),
    def.prefix,
  )
  const params: Record<string, number> = {}
  for (const p of def.params) params[p.key] = p.defaultValue
  const component: ComponentInstance = { id, type: def.type, params, position, rotation }
  return { circuit: { ...circuit, components: [...circuit.components, component] }, id }
}

export function removeComponent(circuit: Circuit, id: string): Circuit {
  return { ...circuit, components: circuit.components.filter((c) => c.id !== id) }
}

export function removeWire(circuit: Circuit, id: string): Circuit {
  return { ...circuit, wires: circuit.wires.filter((w) => w.id !== id) }
}

/** Turn a component a quarter turn clockwise about its origin. */
export function rotateComponent(circuit: Circuit, id: string): Circuit {
  return mapComponent(circuit, id, (c) => ({ ...c, rotation: (((c.rotation + 90) % 360) as Rotation) }))
}

export function setParam(circuit: Circuit, id: string, key: string, value: number): Circuit {
  return mapComponent(circuit, id, (c) => (c.params[key] === value ? c : { ...c, params: { ...c.params, [key]: value } }))
}

/** Add a wire through the given points. Returns null when the wire would have no length. */
export function addWire(circuit: Circuit, points: readonly Point[]): { circuit: Circuit; id: string } | null {
  const clean = simplify(points)
  if (clean.length < 2) return null
  const id = nextId(
    circuit.wires.map((w) => w.id),
    'W',
  )
  return { circuit: { ...circuit, wires: [...circuit.wires, { id, points: clean }] }, id }
}

/**
 * Move a component by a whole number of grid units. Wire ends attached to its terminals come
 * along: a wire attached at both ends moves bodily, a wire attached at one end bends so that it
 * keeps running horizontally and vertically.
 */
export function moveComponent(circuit: Circuit, registry: Registry, id: string, delta: Point): Circuit {
  if (delta.x === 0 && delta.y === 0) return circuit
  const component = circuit.components.find((c) => c.id === id)
  const def = component && registry.get(component.type)
  if (!component || !def) return circuit
  const attached = new Set(def.terminals.map((t) => pointKey(toWorld(t.position, component.position, component.rotation))))

  const wires = circuit.wires.map((wire): Wire => {
    const first = wire.points[0]
    const last = wire.points[wire.points.length - 1]
    const moveFirst = first !== undefined && attached.has(pointKey(first))
    const moveLast = last !== undefined && wire.points.length > 1 && attached.has(pointKey(last))
    if (!moveFirst && !moveLast) return wire
    if (moveFirst && moveLast) return { ...wire, points: wire.points.map((p) => add(p, delta)) }
    let points = [...wire.points]
    if (moveFirst) points = dragFirstPoint(points, delta)
    if (moveLast) points = dragFirstPoint(points.reverse(), delta).reverse()
    return { ...wire, points: simplify(points) }
  })
  const components = circuit.components.map((c) => (c.id === id ? { ...c, position: add(c.position, delta) } : c))
  return { components, wires }
}

/** Move the first point of a polyline, bending the start so the first segment keeps its direction. */
function dragFirstPoint(points: Point[], delta: Point): Point[] {
  const [p0, p1, ...rest] = points
  const moved = add(p0, delta)
  if (!p1) return [moved]
  const horizontal = p0.y === p1.y
  const vertical = p0.x === p1.x
  if (rest.length === 0) {
    // A straight wire: add a corner next to the moved end.
    if (horizontal && moved.y !== p1.y) return [moved, { x: moved.x, y: p1.y }, p1]
    if (vertical && moved.x !== p1.x) return [moved, { x: p1.x, y: moved.y }, p1]
    return [moved, p1]
  }
  // Slide the first bend along with the end, so the next segment keeps its direction too.
  if (horizontal) return [moved, { x: p1.x, y: moved.y }, ...rest]
  if (vertical) return [moved, { x: moved.x, y: p1.y }, ...rest]
  return [moved, p1, ...rest]
}

/**
 * The wire path from `start` to `end` along the grid: straight if they line up, otherwise an L
 * that leaves `start` horizontally or vertically.
 */
export function route(start: Point, end: Point, firstAxis: 'horizontal' | 'vertical'): Point[] {
  if (start.x === end.x || start.y === end.y) return [start, end]
  const corner = firstAxis === 'horizontal' ? { x: end.x, y: start.y } : { x: start.x, y: end.y }
  return [start, corner, end]
}

/** Drop repeated points and points in the middle of a straight run. */
export function simplify(points: readonly Point[]): Point[] {
  const out: Point[] = []
  for (const p of points) {
    const last = out[out.length - 1]
    if (last && last.x === p.x && last.y === p.y) continue
    out.push(p)
  }
  for (let i = out.length - 2; i >= 1; i--) {
    const [a, b, c] = [out[i - 1], out[i], out[i + 1]]
    const between =
      (a.y === b.y && b.y === c.y && (b.x - a.x) * (c.x - b.x) > 0) ||
      (a.x === b.x && b.x === c.x && (b.y - a.y) * (c.y - b.y) > 0)
    if (between) out.splice(i, 1)
  }
  return out
}

/** Where a component's symbol sits in world coordinates. */
export function componentBounds(component: ComponentInstance, def: ComponentDef): Bounds {
  const { x, y, width, height } = def.symbol.bounds
  const corners = [
    { x, y },
    { x: x + width, y },
    { x, y: y + height },
    { x: x + width, y: y + height },
  ].map((p) => toWorld(p, component.position, component.rotation))
  return {
    minX: Math.min(...corners.map((p) => p.x)),
    minY: Math.min(...corners.map((p) => p.y)),
    maxX: Math.max(...corners.map((p) => p.x)),
    maxY: Math.max(...corners.map((p) => p.y)),
  }
}

export function circuitBounds(circuit: Circuit, registry: Registry): Bounds | null {
  let bounds: Bounds | null = null
  for (const c of circuit.components) {
    const def = registry.get(c.type)
    if (def) bounds = unionBounds(bounds, componentBounds(c, def))
  }
  for (const w of circuit.wires) {
    for (const p of w.points) bounds = unionBounds(bounds, { minX: p.x, minY: p.y, maxX: p.x, maxY: p.y })
  }
  return bounds
}

function mapComponent(circuit: Circuit, id: string, f: (c: ComponentInstance) => ComponentInstance): Circuit {
  let changed = false
  const components = circuit.components.map((c) => {
    if (c.id !== id) return c
    const next = f(c)
    if (next !== c) changed = true
    return next
  })
  return changed ? { ...circuit, components } : circuit
}

function add(p: Point, d: Point): Point {
  return { x: p.x + d.x, y: p.y + d.y }
}
