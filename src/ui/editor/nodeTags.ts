/**
 * Where to put each node's letter (A, B, C, …) so the steps can refer to it: next to the node's
 * top-left point, on whichever diagonal is clear of parts and wires. Pure, so it can be tested.
 */
import type { Circuit, Netlist, Point, Registry } from '../../core'
import { segmentCrossesBox, overlaps } from './labels'
import { componentBounds } from './ops'
import type { Bounds } from './viewport'

export interface NodeTag {
  readonly node: number
  readonly name: string
  /** Centre of the tag, world units. */
  readonly x: number
  readonly y: number
  readonly radius: number
  readonly box: Bounds
}

export function layoutNodeTags(netlist: Netlist, circuit: Circuit, registry: Registry, radius: number): NodeTag[] {
  const parts = circuit.components.flatMap((c) => {
    const def = registry.get(c.type)
    return def ? [componentBounds(c, def)] : []
  })
  const segments = circuit.wires.flatMap((w) => w.points.slice(1).map((p, i) => [w.points[i], p] as const))
  const offset = radius + 0.15
  const directions: Point[] = [
    { x: -1, y: -1 },
    { x: 1, y: -1 },
    { x: -1, y: 1 },
    { x: 1, y: 1 },
  ]
  const placed: Bounds[] = []
  return netlist.nodes.map((node) => {
    let best: { x: number; y: number; box: Bounds; cost: number } | null = null
    for (const d of directions) {
      const x = node.anchor.x + d.x * offset
      const y = node.anchor.y + d.y * offset
      const box = { minX: x - radius, minY: y - radius, maxX: x + radius, maxY: y + radius }
      let cost = 0
      for (const b of parts) if (overlaps(box, b)) cost += 10
      for (const b of placed) if (overlaps(box, b)) cost += 10
      for (const [p, q] of segments) if (segmentCrossesBox(p, q, box)) cost += 1
      if (!best || cost < best.cost) best = { x, y, box, cost }
      if (cost === 0) break
    }
    const chosen = best as { x: number; y: number; box: Bounds }
    placed.push(chosen.box)
    return { node: node.index, name: node.name, x: chosen.x, y: chosen.y, radius, box: chosen.box }
  })
}
