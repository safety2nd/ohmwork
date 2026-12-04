/**
 * Where current flows on the drawing: through every component and along every piece of wire.
 *
 * Component currents come from the solver. Wire currents come from Kirchhoff's current law on
 * each node's wire network: each terminal pushes its component's current in (or draws it out),
 * and on a tree of wires that fixes the current in every segment. Redundant wire loops carry
 * nothing (the split round a zero-resistance loop is undetermined), and separate ground symbols
 * are joined through an invisible link, since they are one node.
 */
import { toWorld, type Circuit, type ComponentDef, type ComponentInstance, type Netlist, type Point, type Registry, type Solution, type WireSegment } from '../../core'

export interface Track {
  readonly id: string
  /** Polyline in the direction conventional current flows (world units). */
  readonly points: readonly Point[]
  /** Size of the current, A. Zero when it is negligible. */
  readonly current: number
  /** Branch whose colour this track takes, or null for wire that carries several branches' current. */
  readonly branch: number | null
  readonly componentId?: string
  readonly wireId?: string
}

export interface Flows {
  readonly tracks: readonly Track[]
  /** Largest component current, A. */
  readonly maxCurrent: number
}

/** Currents smaller than this fraction of the largest are treated as zero (no dots). */
const NEGLIGIBLE = 1e-9

export function computeFlows(netlist: Netlist, circuit: Circuit, registry: Registry, solution: Solution): Flows {
  const components = new Map(circuit.components.map((c) => [c.id, c]))
  const maxCurrent = Math.max(0, ...Object.values(solution.components).map((r) => Math.abs(r.current)))
  const size = (i: number) => (Math.abs(i) <= NEGLIGIBLE * maxCurrent ? 0 : Math.abs(i))
  const tracks: Track[] = []

  // Through components, along each one's own animation path.
  for (const e of netlist.elements) {
    const c = components.get(e.componentId)
    if (!c || e.def.animation.kind !== 'flow') continue
    const current = solution.components[e.componentId]?.current ?? 0
    const path = e.def.animation.path.map((p) => toWorld(p, c.position, c.rotation))
    tracks.push({
      id: `e:${e.componentId}`,
      points: current < 0 ? [...path].reverse() : path,
      current: size(current),
      branch: netlist.elementBranch[e.componentId] ?? null,
      componentId: e.componentId,
    })
  }

  // Along wires, node by node.
  for (const node of netlist.nodes) {
    const index = new Map<string, number>()
    const points: Point[] = []
    const injected: number[] = []
    const branchesAt: number[][] = []
    const vertex = (p: Point | null): number => {
      const key = p ? `${p.x},${p.y}` : 'ground'
      let i = index.get(key)
      if (i === undefined) {
        i = points.length
        index.set(key, i)
        points.push(p ?? { x: Number.NaN, y: Number.NaN })
        injected.push(0)
        branchesAt.push([])
      }
      return i
    }
    const edges: { a: number; b: number; segment: WireSegment | null }[] = []
    for (const s of node.segments) edges.push({ a: vertex(s.a), b: vertex(s.b), segment: s })

    for (const t of node.terminals) {
      const c = components.get(t.componentId)
      const def = c && registry.get(c.type)
      if (!c || !def) continue
      const at = vertex(terminalPoint(c, def, t.terminal))
      if (def.kind === 'ground') {
        edges.push({ a: at, b: vertex(null), segment: null })
        continue
      }
      // Current enters a component at terminal 0 and leaves at terminal 1.
      const current = solution.components[t.componentId]?.current ?? 0
      injected[at] += t.terminal === 0 ? -current : current
      const branch = netlist.elementBranch[t.componentId]
      if (branch !== undefined) branchesAt[at].push(branch)
    }

    // Spanning forest (breadth first), then sums over each subtree, leaves first.
    const adjacent: { to: number; edge: number }[][] = points.map(() => [])
    edges.forEach((e, k) => {
      adjacent[e.a].push({ to: e.b, edge: k })
      adjacent[e.b].push({ to: e.a, edge: k })
    })
    const parentEdge = new Array<number>(points.length).fill(-1)
    const seen = new Array<boolean>(points.length).fill(false)
    const order: number[] = []
    for (let root = 0; root < points.length; root++) {
      if (seen[root]) continue
      seen[root] = true
      const queue = [root]
      while (queue.length > 0) {
        const v = queue.shift() as number
        order.push(v)
        for (const { to, edge } of adjacent[v]) {
          if (seen[to]) continue
          seen[to] = true
          parentEdge[to] = edge
          queue.push(to)
        }
      }
    }
    const sum = [...injected]
    const counts = branchesAt.map((list) => {
      const m = new Map<number, number>()
      for (const b of list) m.set(b, (m.get(b) ?? 0) + 1)
      return m
    })
    const total = new Map<number, number>()
    for (const m of counts) for (const [b, n] of m) total.set(b, (total.get(b) ?? 0) + n)

    const treeEdges = new Set<number>()
    for (let k = order.length - 1; k >= 0; k--) {
      const child = order[k]
      const edgeIndex = parentEdge[child]
      if (edgeIndex < 0) continue
      treeEdges.add(edgeIndex)
      const edge = edges[edgeIndex]
      const parent = edge.a === child ? edge.b : edge.a
      // Current leaving the child's subtree through this edge, towards the parent.
      const flow = sum[child]
      if (edge.segment) {
        const childSide = counts[child]
        const parentSide = new Map<number, number>()
        for (const [b, n] of total) {
          const rest = n - (childSide.get(b) ?? 0)
          if (rest > 0) parentSide.set(b, rest)
        }
        tracks.push({
          id: `w:${node.index}:${edgeIndex}`,
          points: flow >= 0 ? [points[child], points[parent]] : [points[parent], points[child]],
          current: size(flow),
          branch: onlyBranch(childSide) ?? onlyBranch(parentSide),
          wireId: edge.segment.wireId,
        })
      }
      sum[parent] += sum[child]
      for (const [b, n] of counts[child]) counts[parent].set(b, (counts[parent].get(b) ?? 0) + n)
    }
    // Wire that closes a loop carries nothing.
    edges.forEach((edge, k) => {
      if (treeEdges.has(k) || !edge.segment) return
      tracks.push({
        id: `w:${node.index}:${k}`,
        points: [edge.segment.a, edge.segment.b],
        current: 0,
        branch: null,
        wireId: edge.segment.wireId,
      })
    })
  }
  return { tracks, maxCurrent }
}

/** Which way current flows through a two-terminal part on screen: →, ←, ↑ or ↓ ('' for none). */
export function currentArrow(c: ComponentInstance, def: ComponentDef, current: number): string {
  if (def.terminals.length !== 2 || current === 0) return ''
  const a = terminalPoint(c, def, 0)
  const b = terminalPoint(c, def, 1)
  const sign = current > 0 ? 1 : -1
  const dx = (b.x - a.x) * sign
  const dy = (b.y - a.y) * sign
  if (Math.abs(dx) >= Math.abs(dy)) return dx > 0 ? '→' : '←'
  return dy > 0 ? '↓' : '↑'
}

function terminalPoint(c: ComponentInstance, def: ComponentDef, terminal: number): Point {
  return toWorld(def.terminals[terminal].position, c.position, c.rotation)
}

function onlyBranch(counts: ReadonlyMap<number, number>): number | null {
  const present = [...counts].filter(([, n]) => n > 0)
  return present.length === 1 ? present[0][0] : null
}
