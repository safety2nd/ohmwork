/**
 * Test support: build a real, drawn circuit from a plain connection list, so tests can say
 * "R1 between a and b" without placing every wire by hand. The drawing still goes through the
 * normal netlist extraction, so these tests exercise the geometry rules too.
 *
 * Layout: component i sits horizontally at y = 4(i + 1), terminal 0 on the left and terminal 1
 * on the right. Node k is a bus that runs down the left side at x = −10 − 2k, over the top at
 * y = −10 − 2k and down the right side at x = 10 + 2k. Each terminal gets a horizontal wire
 * to its bus. Wires only ever cross mid-segment, which does not connect them.
 */
import { defaultRegistry } from '../model/components'
import { part, wire } from '../model/build'
import { toWorld } from '../model/geometry'
import type { Registry } from '../model/registry'
import type { Circuit, ComponentInstance, Params, Rotation, Wire } from '../model/types'

/** [id, type, params, node at terminal 0, node at terminal 1]; ground symbols list one node. */
export type Connection = readonly [id: string, type: string, params: Params, ...nodes: string[]]

const ROTATIONS: readonly Rotation[] = [0, 90, 180, 270]

export function circuitFromConnections(connections: readonly Connection[], registry: Registry = defaultRegistry): Circuit {
  const nodeNames: string[] = []
  const nodeOf = (name: string): number => {
    let k = nodeNames.indexOf(name)
    if (k < 0) k = nodeNames.push(name) - 1
    return k
  }
  connections.forEach(([, , , ...nodes]) => nodes.forEach(nodeOf))

  const left = (k: number) => -10 - 2 * k
  const right = (k: number) => 10 + 2 * k
  const top = (k: number) => -10 - 2 * k
  const bottom = 4 * (connections.length + 1)

  const components: ComponentInstance[] = []
  const wires: Wire[] = []
  connections.forEach(([id, type, params, ...nodes], i) => {
    const def = registry.get(type)
    if (!def) throw new Error(`Unknown type ${type}`)
    if (def.terminals.length === 1) {
      const k = nodeOf(nodes[0])
      components.push(part(id, type, left(k), bottom, 0, params))
      return
    }
    if (def.terminals.length !== 2) throw new Error(`Only one- and two-terminal parts are supported, got ${type}`)
    const y = 4 * (i + 1)
    // Pick the rotation that puts terminal 0 at (−2, y) and terminal 1 at (2, y).
    const rotation = ROTATIONS.find((r) => {
      const t0 = toWorld(def.terminals[0].position, { x: 0, y }, r)
      const t1 = toWorld(def.terminals[1].position, { x: 0, y }, r)
      return t0.x === -2 && t0.y === y && t1.x === 2 && t1.y === y
    })
    if (rotation === undefined) throw new Error(`${type} does not have terminals at (−2, 0) and (2, 0) in any rotation`)
    components.push(part(id, type, 0, y, rotation, params))
    wires.push(wire(`${id}-a`, [-2, y], [left(nodeOf(nodes[0])), y]))
    wires.push(wire(`${id}-b`, [2, y], [right(nodeOf(nodes[1])), y]))
  })
  nodeNames.forEach((_, k) => {
    wires.push(wire(`bus-${k}`, [left(k), bottom], [left(k), top(k)], [right(k), top(k)], [right(k), bottom]))
  })
  return { components, wires }
}

/** Deterministic pseudo-random numbers in [0, 1) for reproducible randomised tests. */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
