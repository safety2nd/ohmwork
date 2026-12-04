import { UnionFind } from './unionFind'

export interface Edge {
  readonly a: number
  readonly b: number
}

/** Label each vertex with the index of its connected component (0, 1, 2, … in vertex order). */
export function connectedComponents(vertexCount: number, edges: readonly Edge[]): number[] {
  const uf = new UnionFind(vertexCount)
  for (const e of edges) uf.union(e.a, e.b)
  const labelByRoot = new Map<number, number>()
  const labels: number[] = []
  for (let v = 0; v < vertexCount; v++) {
    const root = uf.find(v)
    let label = labelByRoot.get(root)
    if (label === undefined) {
      label = labelByRoot.size
      labelByRoot.set(root, label)
    }
    labels.push(label)
  }
  return labels
}

/**
 * Edges whose removal disconnects the graph (Tarjan). Works on multigraphs: two parallel
 * edges between the same vertices are never bridges, and self-loops are never bridges.
 */
export function findBridges(vertexCount: number, edges: readonly Edge[]): Set<number> {
  const adjacent: { to: number; edge: number }[][] = Array.from({ length: vertexCount }, () => [])
  edges.forEach((e, edge) => {
    if (e.a === e.b) return
    adjacent[e.a].push({ to: e.b, edge })
    adjacent[e.b].push({ to: e.a, edge })
  })
  const discovered = new Array<number>(vertexCount).fill(-1)
  const low = new Array<number>(vertexCount).fill(0)
  const bridges = new Set<number>()
  let time = 0

  const visit = (u: number, parentEdge: number): void => {
    discovered[u] = low[u] = time++
    for (const { to, edge } of adjacent[u]) {
      if (edge === parentEdge) continue
      if (discovered[to] === -1) {
        visit(to, edge)
        low[u] = Math.min(low[u], low[to])
        if (low[to] > discovered[u]) bridges.add(edge)
      } else {
        low[u] = Math.min(low[u], discovered[to])
      }
    }
  }
  for (let v = 0; v < vertexCount; v++) if (discovered[v] === -1) visit(v, -1)
  return bridges
}
