import { describe, expect, it } from 'vitest'
import { seriesParallel, twoSources, wheatstone } from '../examples'
import { part, wire } from '../model/build'
import type { Circuit } from '../model/types'
import { buildNetlist, nodeName } from './extract'
import type { Netlist } from './types'

/** Name of the node at a component terminal. */
function at(netlist: Netlist, componentId: string, terminal: number): string {
  return netlist.nodes[netlist.componentNodes[componentId][terminal]].name
}

/** Component ids of each branch, as sorted strings, for order-independent comparison. */
function branchSets(netlist: Netlist): string[] {
  return netlist.branches.map((b) => b.elements.map((e) => e.componentId).sort().join('+')).sort()
}

describe('example 1: series-parallel', () => {
  const netlist = buildNetlist(seriesParallel)

  it('finds four nodes and names the junctions first', () => {
    expect(netlist.nodes.map((n) => n.name)).toEqual(['A', 'B', 'C', 'D'])
    // A: top rail after R1, B: bottom rail before R2.
    for (const r of ['R3', 'R4', 'R5']) {
      expect(at(netlist, r, 0)).toBe('A')
      expect(at(netlist, r, 1)).toBe('B')
    }
    expect(at(netlist, 'R1', 1)).toBe('A')
    expect(at(netlist, 'R2', 1)).toBe('B')
    expect(at(netlist, 'V1', 0)).toBe('C')
    expect(at(netlist, 'R1', 0)).toBe('C')
  })

  it('uses the negative terminal of V1 as the reference when there is no ground', () => {
    expect(netlist.referenceReason).toBe('voltageSource')
    expect(netlist.referenceComponentId).toBe('V1')
    expect(netlist.reference).toBe(netlist.componentNodes.V1[1])
    expect(netlist.nodes[netlist.reference].isReference).toBe(true)
    expect(netlist.nodes[netlist.reference].name).toBe('D')
  })

  it('groups V1, R1 and R2 into one series branch', () => {
    expect(branchSets(netlist)).toEqual(['R1+R2+V1', 'R3', 'R4', 'R5'])
  })

  it('splits the top rail wire wherever a resistor touches it', () => {
    const top = netlist.nodes[0]
    expect(top.wireIds).toEqual(['W2'])
    expect(top.segments.map((s) => [s.a.x, s.b.x])).toEqual([
      [6, 9],
      [9, 14],
      [14, 19],
    ])
  })
})

describe('example 2: Wheatstone bridge', () => {
  const netlist = buildNetlist(wheatstone)

  it('names the nodes A, B, C and D as in the textbook figure', () => {
    expect(netlist.nodes.map((n) => n.name)).toEqual(['A', 'B', 'C', 'D'])
    expect(at(netlist, 'V1', 0)).toBe('A')
    expect([at(netlist, 'R1', 0), at(netlist, 'R1', 1)]).toEqual(['A', 'B'])
    expect([at(netlist, 'R2', 0), at(netlist, 'R2', 1)]).toEqual(['A', 'C'])
    expect([at(netlist, 'R3', 0), at(netlist, 'R3', 1)]).toEqual(['B', 'D'])
    expect([at(netlist, 'R4', 0), at(netlist, 'R4', 1)]).toEqual(['C', 'D'])
    expect([at(netlist, 'R5', 0), at(netlist, 'R5', 1)]).toEqual(['B', 'C'])
  })

  it('uses the ground node as the reference', () => {
    expect(netlist.referenceReason).toBe('ground')
    expect(netlist.nodes[netlist.reference].name).toBe('D')
    expect(netlist.nodes[netlist.reference].hasGround).toBe(true)
    expect(netlist.groundIds).toEqual(['GND1'])
    expect(netlist.elements.map((e) => e.componentId)).not.toContain('GND1')
  })

  it('has one branch per element, since every node is a junction', () => {
    expect(branchSets(netlist)).toEqual(['R1', 'R2', 'R3', 'R4', 'R5', 'V1'])
    const r5 = netlist.branches[netlist.elementBranch.R5]
    expect([netlist.nodes[r5.from].name, netlist.nodes[r5.to].name]).toEqual(['B', 'C'])
  })
})

describe('example 3: two sources', () => {
  const netlist = buildNetlist(twoSources)

  it('names the junction A', () => {
    expect(at(netlist, 'R1', 1)).toBe('A')
    expect(at(netlist, 'R2', 1)).toBe('A')
    expect(at(netlist, 'R3', 0)).toBe('A')
    expect(netlist.nodes[netlist.reference].hasGround).toBe(true)
  })

  it('pairs each source with its series resistor', () => {
    expect(branchSets(netlist)).toEqual(['R1+V1', 'R2+V2', 'R3'])
  })
})

describe('connection rules', () => {
  const r = (id: string, x: number, y: number, rotation: 0 | 90 = 0) => part(id, 'resistor', x, y, rotation)

  function sameNode(circuit: Circuit, a: [string, number], b: [string, number]): boolean {
    const n = buildNetlist(circuit)
    return n.componentNodes[a[0]][a[1]] === n.componentNodes[b[0]][b[1]]
  }

  it('connects terminals that touch', () => {
    const circuit = { components: [r('R1', 0, 0), r('R2', 4, 0)], wires: [] }
    expect(sameNode(circuit, ['R1', 1], ['R2', 0])).toBe(true)
  })

  it('connects a terminal that lands on the middle of a wire', () => {
    // R2 stands vertically on the wire from R1's right end.
    const circuit = { components: [r('R1', 0, 0), r('R2', 5, 2, 90)], wires: [wire('W1', [2, 0], [8, 0])] }
    expect(sameNode(circuit, ['R1', 1], ['R2', 0])).toBe(true)
  })

  it('connects a wire end that lands on the middle of another wire (T-junction)', () => {
    const circuit = {
      components: [r('R1', 0, 0), r('R2', 10, 6)],
      wires: [wire('W1', [2, 0], [12, 0]), wire('W2', [6, 0], [6, 6], [8, 6])],
    }
    expect(sameNode(circuit, ['R1', 1], ['R2', 0])).toBe(true)
  })

  it('does not connect wires that only cross', () => {
    const circuit = {
      components: [r('R1', 0, 0), r('R2', 8, 4), r('R3', 4, 8, 90)],
      wires: [wire('W1', [2, 0], [2, 4], [6, 4]), wire('W2', [4, 2], [4, 6])],
    }
    // W1 runs from R1 to R2 and crosses W2 (which runs down to R3) at (4, 4).
    expect(sameNode(circuit, ['R1', 1], ['R2', 0])).toBe(true)
    expect(sameNode(circuit, ['R1', 1], ['R3', 0])).toBe(false)
  })

  it('connects wires that share a bend point', () => {
    const circuit = {
      components: [r('R1', 0, 0), r('R2', 10, 4)],
      wires: [wire('W1', [2, 0], [4, 0], [4, 4]), wire('W2', [4, 0], [8, 0], [8, 4])],
    }
    expect(sameNode(circuit, ['R1', 1], ['R2', 0])).toBe(true)
  })

  it('treats every ground symbol as one node', () => {
    const circuit = {
      components: [r('R1', 0, 0), r('R2', 20, 0), part('GND1', 'ground', 2, 0), part('GND2', 'ground', 18, 0)],
      wires: [],
    }
    const netlist = buildNetlist(circuit)
    expect(netlist.componentNodes.R1[1]).toBe(netlist.componentNodes.R2[0])
    expect(netlist.nodes[netlist.reference].degree).toBe(2)
  })

  it('reports wires that touch no terminal', () => {
    const circuit = { components: [r('R1', 0, 0)], wires: [wire('W1', [2, 0], [2, 3]), wire('W9', [20, 20], [24, 20])] }
    const netlist = buildNetlist(circuit)
    expect(netlist.floatingWireIds).toEqual(['W9'])
    expect(netlist.nodes[netlist.componentNodes.R1[1]].wireIds).toEqual(['W1'])
  })

  it('ignores repeated points in a wire', () => {
    const circuit = { components: [r('R1', 0, 0), r('R2', 8, 0)], wires: [wire('W1', [2, 0], [2, 0], [6, 0])] }
    expect(sameNode(circuit, ['R1', 1], ['R2', 0])).toBe(true)
  })
})

describe('reference node', () => {
  it('falls back to the tail of the first current source, then to the first node', () => {
    const withCurrentSource = buildNetlist({
      components: [part('I1', 'currentSource', 0, 2), part('R1', 'resistor', 2, 0, 90)],
      wires: [],
    })
    expect(withCurrentSource.referenceReason).toBe('currentSource')
    expect(withCurrentSource.reference).toBe(withCurrentSource.componentNodes.I1[0])

    const passiveOnly = buildNetlist({ components: [part('R1', 'resistor', 0, 0)], wires: [] })
    expect(passiveOnly.referenceReason).toBe('firstNode')
    expect(passiveOnly.nodes[passiveOnly.reference].anchor).toEqual({ x: -2, y: 0 })
  })

  it('is -1 for an empty circuit', () => {
    const empty = buildNetlist({ components: [], wires: [] })
    expect(empty.reference).toBe(-1)
    expect(empty.referenceReason).toBe('none')
  })
})

describe('branches', () => {
  it('turns a single loop into one closed branch', () => {
    // V1 and R1 side by side, joined top and bottom.
    const netlist = buildNetlist({
      components: [part('V1', 'voltageSource', 0, 2), part('R1', 'resistor', 4, 2, 90)],
      wires: [wire('W1', [0, 0], [4, 0]), wire('W2', [0, 4], [4, 4])],
    })
    expect(netlist.branches).toHaveLength(1)
    const [branch] = netlist.branches
    expect(branch.from).toBe(branch.to)
    expect(branch.elements.map((e) => e.componentId).sort()).toEqual(['R1', 'V1'])
  })

  it('orients branches from the lower node index to the higher one', () => {
    for (const circuit of [seriesParallel, wheatstone, twoSources]) {
      for (const b of buildNetlist(circuit).branches) expect(b.from).toBeLessThanOrEqual(b.to)
    }
  })
})

describe('nodeName', () => {
  it('counts A…Z, then AA, AB, …', () => {
    expect([0, 1, 25, 26, 27, 51, 52, 701, 702].map(nodeName)).toEqual([
      'A',
      'B',
      'Z',
      'AA',
      'AB',
      'AZ',
      'BA',
      'ZZ',
      'AAA',
    ])
  })
})
