import { pointKey, toWorld, type Circuit, type Netlist, type Point, type Registry } from '../../core'

/**
 * Points where three or more connections meet (wire ends, T-junctions, terminals): these get a
 * dot, the usual schematic sign that wires there are joined.
 */
export function junctionPoints(netlist: Netlist, circuit: Circuit, registry: Registry): Point[] {
  const count = new Map<string, { point: Point; n: number }>()
  const bump = (p: Point) => {
    const key = pointKey(p)
    const entry = count.get(key)
    if (entry) entry.n++
    else count.set(key, { point: p, n: 1 })
  }
  for (const node of netlist.nodes) {
    for (const s of node.segments) {
      bump(s.a)
      bump(s.b)
    }
  }
  for (const p of terminalPoints(circuit, registry)) bump(p.point)
  return [...count.values()].filter((e) => e.n >= 3).map((e) => e.point)
}

/** Terminals with nothing at all attached: no wire, no other terminal. */
export function openTerminals(netlist: Netlist, circuit: Circuit, registry: Registry): Point[] {
  const open: Point[] = []
  for (const t of terminalPoints(circuit, registry)) {
    const nodeIndex = netlist.componentNodes[t.componentId]?.[t.terminal]
    if (nodeIndex === undefined) continue
    const node = netlist.nodes[nodeIndex]
    if (node.terminals.length === 1 && node.wireIds.length === 0) open.push(t.point)
  }
  return open
}

function terminalPoints(circuit: Circuit, registry: Registry) {
  return circuit.components.flatMap((c) => {
    const def = registry.get(c.type)
    if (!def) return []
    return def.terminals.map((t, terminal) => ({
      componentId: c.id,
      terminal,
      point: toWorld(t.position, c.position, c.rotation),
    }))
  })
}
