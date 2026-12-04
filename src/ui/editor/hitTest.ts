import { toWorld, type Circuit, type Point, type Registry, type Rotation } from '../../core'

export type Hit =
  | { readonly kind: 'terminal'; readonly componentId: string; readonly terminal: number; readonly point: Point }
  | { readonly kind: 'component'; readonly componentId: string }
  | { readonly kind: 'wire'; readonly wireId: string; readonly point: Point }

/**
 * What is under a point (world units). `radius` is the touch tolerance in world units.
 * Terminals win over bodies (so a drag from a terminal draws a wire), bodies win over wires,
 * and later items (drawn on top) win over earlier ones.
 */
export function hitTest(circuit: Circuit, registry: Registry, p: Point, radius: number): Hit | null {
  let terminal: Hit | null = null
  let best = radius
  for (const c of circuit.components) {
    const def = registry.get(c.type)
    if (!def) continue
    def.terminals.forEach((t, i) => {
      const point = toWorld(t.position, c.position, c.rotation)
      const d = Math.hypot(point.x - p.x, point.y - p.y)
      if (d <= best) {
        best = d
        terminal = { kind: 'terminal', componentId: c.id, terminal: i, point }
      }
    })
  }
  if (terminal) return terminal

  for (let i = circuit.components.length - 1; i >= 0; i--) {
    const c = circuit.components[i]
    const def = registry.get(c.type)
    if (!def) continue
    const local = toLocal(p, c.position, c.rotation)
    const b = def.symbol.bounds
    const pad = Math.max(0.2, radius * 0.5)
    if (local.x >= b.x - pad && local.x <= b.x + b.width + pad && local.y >= b.y - pad && local.y <= b.y + b.height + pad) {
      return { kind: 'component', componentId: c.id }
    }
  }

  let wire: Hit | null = null
  let nearest = radius * 0.75
  for (let i = circuit.wires.length - 1; i >= 0; i--) {
    const w = circuit.wires[i]
    for (let k = 1; k < w.points.length; k++) {
      const q = closestPointOnSegment(p, w.points[k - 1], w.points[k])
      const d = Math.hypot(q.x - p.x, q.y - p.y)
      if (d < nearest) {
        nearest = d
        wire = { kind: 'wire', wireId: w.id, point: q }
      }
    }
  }
  return wire
}

export function closestPointOnSegment(p: Point, a: Point, b: Point): Point {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const lengthSq = dx * dx + dy * dy
  if (lengthSq === 0) return a
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lengthSq))
  return { x: a.x + t * dx, y: a.y + t * dy }
}

/** World point to a component's local (unrotated) coordinates. */
function toLocal(p: Point, position: Point, rotation: Rotation): Point {
  const dx = p.x - position.x
  const dy = p.y - position.y
  switch (rotation) {
    case 0:
      return { x: dx, y: dy }
    case 90:
      return { x: dy, y: -dx }
    case 180:
      return { x: -dx, y: -dy }
    case 270:
      return { x: -dy, y: dx }
  }
}
