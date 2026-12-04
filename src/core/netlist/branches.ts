import type { BranchElement, NetBranch, NetElement } from './types'

interface TerminalAt {
  readonly element: number
  readonly terminal: number
}

/**
 * Group elements into series chains. Two elements are in series when they meet at a node
 * where nothing else carries current. Each chain becomes one branch with one current.
 *
 * Chains are oriented from the lower node index to the higher one, so a branch current
 * is positive when it flows from `from` to `to`.
 */
export function findBranches(nodeCount: number, elements: readonly NetElement[]): NetBranch[] {
  const at: TerminalAt[][] = Array.from({ length: nodeCount }, () => [])
  elements.forEach((el, element) => el.nodes.forEach((node, terminal) => at[node].push({ element, terminal })))

  const isInterior = (node: number): boolean => at[node].length === 2 && at[node][0].element !== at[node][1].element
  const twoTerminal = (element: number): boolean => elements[element].nodes.length === 2

  const used = new Array<boolean>(elements.length).fill(false)
  const branches: NetBranch[] = []

  for (let start = 0; start < elements.length; start++) {
    if (used[start] || !twoTerminal(start)) continue
    used[start] = true
    const chain: { element: number; sign: 1 | -1 }[] = [{ element: start, sign: 1 }]
    const nodes: number[] = [elements[start].nodes[0], elements[start].nodes[1]]

    const extend = (forward: boolean): void => {
      for (;;) {
        const end = forward ? nodes[nodes.length - 1] : nodes[0]
        if (!isInterior(end)) return
        const endElement = forward ? chain[chain.length - 1].element : chain[0].element
        const next = at[end].find((t) => t.element !== endElement)
        // Coming back to an element already in the chain means the chain is a closed loop.
        if (!next || used[next.element] || !twoTerminal(next.element)) return
        used[next.element] = true
        const exit = elements[next.element].nodes[1 - next.terminal]
        if (forward) {
          chain.push({ element: next.element, sign: next.terminal === 0 ? 1 : -1 })
          nodes.push(exit)
        } else {
          chain.unshift({ element: next.element, sign: next.terminal === 1 ? 1 : -1 })
          nodes.unshift(exit)
        }
      }
    }
    extend(true)
    extend(false)

    let ordered: BranchElement[] = chain.map((c) => ({ componentId: elements[c.element].componentId, sign: c.sign }))
    let path = nodes
    if (path[0] > path[path.length - 1]) {
      ordered = ordered.reverse().map((e) => ({ componentId: e.componentId, sign: e.sign === 1 ? -1 : 1 }))
      path = [...path].reverse()
    }
    branches.push({
      index: branches.length,
      elements: ordered,
      from: path[0],
      to: path[path.length - 1],
      nodes: path,
    })
  }
  return branches
}
