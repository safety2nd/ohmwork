import { circuitError, type CircuitError } from '../errors'
import { resolveParams, type Registry } from '../model/registry'
import type { Circuit } from '../model/types'
import { connectedComponents, findBridges, type Edge } from './graph'
import type { NetElement, Netlist } from './types'
import { UnionFind } from './unionFind'

/** Checks that need only the component list: known types and parameter ranges. */
export function checkComponents(circuit: Circuit, registry: Registry): CircuitError | null {
  const unknown = circuit.components.filter((c) => !registry.get(c.type)).map((c) => c.id)
  if (unknown.length > 0) return circuitError('unknownComponent', unknown)

  const invalid = circuit.components
    .filter((c) => {
      const def = registry.get(c.type)
      if (!def) return false
      const params = resolveParams(def, c.params)
      return def.params.some((p) => {
        const value = params[p.key]
        return typeof value !== 'number' || !Number.isFinite(value) || value < p.min || value > p.max
      })
    })
    .map((c) => c.id)
  if (invalid.length > 0) return circuitError('invalidValue', invalid)

  const hasSource = circuit.components.some((c) => {
    const kind = registry.get(c.type)?.kind
    return kind === 'voltageSource' || kind === 'currentSource'
  })
  if (!hasSource) return circuitError('noSource')
  return null
}

/**
 * Checks on the connected circuit, in the order a student would want to hear about them.
 * When these pass, the MNA matrix is non-singular (all resistances are positive).
 */
export function checkTopology(netlist: Netlist): CircuitError | null {
  return (
    checkShortedVoltageSources(netlist) ??
    checkIslands(netlist) ??
    checkOpenCircuit(netlist) ??
    checkVoltageSourceLoops(netlist) ??
    checkCurrentSourceCutSets(netlist)
  )
}

function checkShortedVoltageSources(netlist: Netlist): CircuitError | null {
  const shorted = netlist.elements.filter((e) => e.def.kind === 'voltageSource' && e.nodes[0] === e.nodes[1])
  return shorted.length > 0 ? circuitError('voltageSourceShorted', ids(shorted)) : null
}

/** Every element and ground symbol must be reachable from every other one. */
function checkIslands(netlist: Netlist): CircuitError | null {
  const island = connectedComponents(netlist.nodes.length, elementEdges(netlist.elements))
  const islandCount = Math.max(-1, ...island) + 1
  if (islandCount <= 1) return null

  const members: string[][] = Array.from({ length: islandCount }, () => [])
  const sources = new Array<number>(islandCount).fill(0)
  for (const e of netlist.elements) {
    const i = island[e.nodes[0]]
    members[i].push(e.componentId)
    if (isSource(e)) sources[i]++
  }
  for (const id of netlist.groundIds) members[island[netlist.componentNodes[id][0]]].push(id)

  // The island with the most sources (then the most parts) is "the circuit"; the rest are strays.
  let main = 0
  for (let i = 1; i < islandCount; i++) {
    if (sources[i] > sources[main] || (sources[i] === sources[main] && members[i].length > members[main].length)) {
      main = i
    }
  }
  const strays = members.filter((_, i) => i !== main).flat()
  return circuitError('disconnected', strays)
}

/** An element that is a bridge in the node graph is not part of any closed loop: no current can flow. */
function checkOpenCircuit(netlist: Netlist): CircuitError | null {
  const twoTerminal = netlist.elements.filter((e) => e.nodes.length === 2)
  const bridges = findBridges(netlist.nodes.length, elementEdges(twoTerminal))
  const open = twoTerminal.filter((_, i) => bridges.has(i))
  return open.length > 0 ? circuitError('openCircuit', ids(open)) : null
}

/**
 * A loop made only of voltage sources is either contradictory (voltages don't add up) or
 * leaves the loop current undetermined. Either way there is no unique solution.
 */
function checkVoltageSourceLoops(netlist: Netlist): CircuitError | null {
  const sources = netlist.elements.filter((e) => e.def.kind === 'voltageSource')
  const uf = new UnionFind(netlist.nodes.length)
  const tree: { to: number; source: NetElement }[][] = Array.from({ length: netlist.nodes.length }, () => [])

  for (const source of sources) {
    const [plus, minus] = source.nodes
    if (uf.union(plus, minus)) {
      tree[plus].push({ to: minus, source })
      tree[minus].push({ to: plus, source })
      continue
    }
    // plus and minus are already joined by other sources: walk that path to get the implied voltage.
    const path = treePath(tree, plus, minus)
    let implied = 0
    for (const step of path) {
      const value = sourceValue(step.source)
      implied += step.from === step.source.nodes[0] ? value : -value
    }
    const value = sourceValue(source)
    const loop = [source, ...path.map((s) => s.source)]
    const ordered = netlist.elements.filter((e) => loop.includes(e))
    const agree = Math.abs(implied - value) <= 1e-9 * Math.max(1, Math.abs(value), Math.abs(implied))
    return circuitError(agree ? 'voltageSourcesParallel' : 'voltageSourcesConflict', ids(ordered))
  }
  return null
}

/**
 * If some group of nodes is joined to the rest only through current sources, KCL for that group
 * either contradicts itself or leaves its voltage undetermined.
 */
function checkCurrentSourceCutSets(netlist: Netlist): CircuitError | null {
  const uf = new UnionFind(netlist.nodes.length)
  for (const e of netlist.elements) {
    if (e.def.kind === 'currentSource') continue
    for (const n of e.nodes.slice(1)) uf.union(e.nodes[0], n)
  }
  const crossing = netlist.elements.filter(
    (e) => e.def.kind === 'currentSource' && e.nodes.some((n) => !uf.connected(n, e.nodes[0])),
  )
  return crossing.length > 0 ? circuitError('currentSourcesSeries', ids(crossing)) : null
}

function treePath(
  tree: readonly { to: number; source: NetElement }[][],
  start: number,
  goal: number,
): { from: number; source: NetElement }[] {
  const previous = new Map<number, { from: number; source: NetElement }>()
  const queue = [start]
  const seen = new Set([start])
  while (queue.length > 0) {
    const node = queue.shift() as number
    if (node === goal) break
    for (const { to, source } of tree[node]) {
      if (seen.has(to)) continue
      seen.add(to)
      previous.set(to, { from: node, source })
      queue.push(to)
    }
  }
  const path: { from: number; source: NetElement }[] = []
  for (let node = goal; node !== start; ) {
    const step = previous.get(node)
    if (!step) break
    path.unshift(step)
    node = step.from
  }
  return path
}

function elementEdges(elements: readonly NetElement[]): Edge[] {
  const edges: Edge[] = []
  for (const e of elements) {
    for (const n of e.nodes.slice(1)) edges.push({ a: e.nodes[0], b: n })
  }
  return edges
}

function isSource(e: NetElement): boolean {
  return e.def.kind === 'voltageSource' || e.def.kind === 'currentSource'
}

function sourceValue(e: NetElement): number {
  return e.def.sourceValue?.(e.params) ?? 0
}

function ids(elements: readonly NetElement[]): string[] {
  return elements.map((e) => e.componentId)
}
