import { distanceSq, isStrictlyInsideSegment, pointKey, toWorld } from '../model/geometry'
import { defaultRegistry } from '../model/components'
import { resolveParams, type ComponentDef, type Registry } from '../model/registry'
import type { Circuit, Point } from '../model/types'
import { findBranches } from './branches'
import type { NetElement, NetNode, Netlist, ReferenceReason, TerminalRef, WireSegment } from './types'
import { UnionFind } from './unionFind'

interface PlacedTerminal {
  readonly componentId: string
  readonly terminal: number
  readonly def: ComponentDef
  readonly point: Point
  readonly item: number
}

/**
 * Turn a drawing into a netlist.
 *
 * Connection rules:
 * - terminals and wire points at the same grid point are connected
 * - consecutive points of a wire are connected
 * - a terminal or a wire end that lands on the middle of a wire segment connects to it (a T-junction)
 * - two wires that merely cross mid-segment are NOT connected
 * - all ground symbols are one node
 *
 * Throws on component types the registry doesn't know; analyzeCircuit checks for those first.
 */
export function buildNetlist(circuit: Circuit, registry: Registry = defaultRegistry): Netlist {
  const uf = new UnionFind()
  const itemByKey = new Map<string, number>()
  const itemPoint: Point[] = []
  const item = (p: Point): number => {
    const key = pointKey(p)
    let id = itemByKey.get(key)
    if (id === undefined) {
      id = uf.add()
      itemByKey.set(key, id)
      itemPoint.push(p)
    }
    return id
  }

  // 1. Terminals in world coordinates.
  const placed: PlacedTerminal[] = []
  const defs = new Map<string, ComponentDef>()
  for (const c of circuit.components) {
    const def = registry.get(c.type)
    if (!def) throw new Error(`Unknown component type: ${c.type}`)
    defs.set(c.id, def)
    def.terminals.forEach((t, terminal) => {
      const point = toWorld(t.position, c.position, c.rotation)
      placed.push({ componentId: c.id, terminal, def, point, item: item(point) })
    })
  }

  // 2. Wires join their consecutive points.
  const attachments = new Map<string, Point>()
  for (const t of placed) attachments.set(pointKey(t.point), t.point)
  const rawSegments: WireSegment[] = []
  const wireItem = new Map<string, number>()
  for (const wire of circuit.wires) {
    const pts = withoutRepeats(wire.points)
    if (pts.length === 0) continue
    wireItem.set(wire.id, item(pts[0]))
    const last = pts[pts.length - 1]
    attachments.set(pointKey(pts[0]), pts[0])
    attachments.set(pointKey(last), last)
    for (let i = 1; i < pts.length; i++) {
      uf.union(item(pts[i - 1]), item(pts[i]))
      rawSegments.push({ wireId: wire.id, a: pts[i - 1], b: pts[i] })
    }
  }

  // 3. T-junctions: a terminal or wire end on the middle of a segment joins it and splits it.
  const attachmentPoints = [...attachments.values()]
  const segments: WireSegment[] = []
  for (const s of rawSegments) {
    const inside = attachmentPoints.filter((p) => isStrictlyInsideSegment(p, s.a, s.b))
    inside.sort((p, q) => distanceSq(p, s.a) - distanceSq(q, s.a))
    let previous = s.a
    for (const p of inside) {
      uf.union(item(p), item(s.a))
      segments.push({ wireId: s.wireId, a: previous, b: p })
      previous = p
    }
    segments.push({ wireId: s.wireId, a: previous, b: s.b })
  }

  // 4. Every ground symbol is the same node.
  const groundTerminals = placed.filter((t) => t.def.kind === 'ground')
  for (const g of groundTerminals.slice(1)) uf.union(groundTerminals[0].item, g.item)

  // 5. Each connected set that holds at least one terminal is a node.
  const terminalsByRoot = new Map<number, PlacedTerminal[]>()
  for (const t of placed) {
    const root = uf.find(t.item)
    const list = terminalsByRoot.get(root)
    if (list) list.push(t)
    else terminalsByRoot.set(root, [t])
  }
  const roots = [...terminalsByRoot.keys()]

  const anchors = new Map<number, Point>()
  itemPoint.forEach((p, id) => {
    const root = uf.find(id)
    if (!terminalsByRoot.has(root)) return
    const current = anchors.get(root)
    if (!current || p.y < current.y || (p.y === current.y && p.x < current.x)) anchors.set(root, p)
  })
  const degree = (root: number): number =>
    (terminalsByRoot.get(root) ?? []).filter((t) => t.def.kind !== 'ground').length

  // 6. Reference node.
  const terminalRoot = (componentId: string, terminal: number): number => {
    const t = placed.find((p) => p.componentId === componentId && p.terminal === terminal)
    return t ? uf.find(t.item) : -1
  }
  const readingOrder = (a: number, b: number): number => {
    const pa = anchors.get(a) as Point
    const pb = anchors.get(b) as Point
    return pa.y - pb.y || pa.x - pb.x
  }
  let referenceRoot = -1
  let referenceReason: ReferenceReason = 'none'
  let referenceComponentId: string | null = null
  const firstOfKind = (kind: ComponentDef['kind']) => circuit.components.find((c) => defs.get(c.id)?.kind === kind)
  const firstVoltageSource = firstOfKind('voltageSource')
  const firstCurrentSource = firstOfKind('currentSource')
  if (groundTerminals.length > 0) {
    referenceRoot = uf.find(groundTerminals[0].item)
    referenceReason = 'ground'
  } else if (firstVoltageSource) {
    // The negative terminal of the first voltage source.
    referenceRoot = terminalRoot(firstVoltageSource.id, 1)
    referenceReason = 'voltageSource'
    referenceComponentId = firstVoltageSource.id
  } else if (firstCurrentSource) {
    // The terminal where current enters the first current source.
    referenceRoot = terminalRoot(firstCurrentSource.id, 0)
    referenceReason = 'currentSource'
    referenceComponentId = firstCurrentSource.id
  } else if (roots.length > 0) {
    referenceRoot = [...roots].sort(readingOrder)[0]
    referenceReason = 'firstNode'
  }

  // 7. Names: junctions (three or more terminals) first, then the other nodes, each group in
  //    reading order (top to bottom, left to right); the reference node comes last.
  const nonReference = roots.filter((r) => r !== referenceRoot)
  const ordered = [
    ...nonReference.filter((r) => degree(r) >= 3).sort(readingOrder),
    ...nonReference.filter((r) => degree(r) < 3).sort(readingOrder),
    ...(referenceRoot >= 0 ? [referenceRoot] : []),
  ]
  const nodeIndex = new Map<number, number>(ordered.map((root, index) => [root, index]))

  const wiresByRoot = new Map<number, string[]>()
  const floatingWireIds: string[] = []
  for (const [wireId, wItem] of wireItem) {
    const root = uf.find(wItem)
    if (!terminalsByRoot.has(root)) {
      floatingWireIds.push(wireId)
      continue
    }
    const list = wiresByRoot.get(root)
    if (list) list.push(wireId)
    else wiresByRoot.set(root, [wireId])
  }
  const segmentsByRoot = new Map<number, WireSegment[]>()
  for (const s of segments) {
    const root = uf.find(item(s.a))
    if (!terminalsByRoot.has(root)) continue
    const list = segmentsByRoot.get(root)
    if (list) list.push(s)
    else segmentsByRoot.set(root, [s])
  }

  const nodes: NetNode[] = ordered.map((root, index) => {
    const terminals = terminalsByRoot.get(root) ?? []
    return {
      index,
      name: nodeName(index),
      isReference: root === referenceRoot,
      hasGround: terminals.some((t) => t.def.kind === 'ground'),
      terminals: terminals.map((t): TerminalRef => ({ componentId: t.componentId, terminal: t.terminal })),
      wireIds: wiresByRoot.get(root) ?? [],
      segments: segmentsByRoot.get(root) ?? [],
      anchor: anchors.get(root) as Point,
      degree: degree(root),
    }
  })

  // 8. Elements and branches.
  const componentNodes: Record<string, number[]> = {}
  for (const t of placed) {
    const list = (componentNodes[t.componentId] ??= [])
    list[t.terminal] = nodeIndex.get(uf.find(t.item)) as number
  }
  const elements: NetElement[] = []
  const groundIds: string[] = []
  for (const c of circuit.components) {
    const def = defs.get(c.id) as ComponentDef
    if (def.kind === 'ground') {
      groundIds.push(c.id)
      continue
    }
    elements.push({ componentId: c.id, def, params: resolveParams(def, c.params), nodes: componentNodes[c.id] })
  }
  const branches = findBranches(nodes.length, elements)
  const elementBranch: Record<string, number> = {}
  for (const b of branches) for (const e of b.elements) elementBranch[e.componentId] = b.index

  return {
    nodes,
    elements,
    groundIds,
    reference: referenceRoot >= 0 ? (nodeIndex.get(referenceRoot) as number) : -1,
    referenceReason,
    referenceComponentId,
    branches,
    componentNodes,
    elementBranch,
    floatingWireIds,
  }
}

/** A, B, …, Z, AA, AB, … */
export function nodeName(index: number): string {
  let name = ''
  let n = index
  do {
    name = String.fromCharCode(65 + (n % 26)) + name
    n = Math.floor(n / 26) - 1
  } while (n >= 0)
  return name
}

export function findElement(netlist: Netlist, componentId: string): NetElement | undefined {
  return netlist.elements.find((e) => e.componentId === componentId)
}

function withoutRepeats(points: readonly Point[]): Point[] {
  const out: Point[] = []
  for (const p of points) {
    const last = out[out.length - 1]
    if (!last || last.x !== p.x || last.y !== p.y) out.push(p)
  }
  return out
}
