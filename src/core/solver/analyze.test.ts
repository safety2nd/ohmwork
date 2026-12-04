import { describe, expect, it } from 'vitest'
import { examples, seriesParallel, twoSources, wheatstone } from '../examples'
import { part } from '../model/build'
import type { Circuit } from '../model/types'
import type { Netlist } from '../netlist/types'
import { circuitFromConnections, seededRandom, type Connection } from '../testing/connections'
import { residuals, worstResidual } from '../testing/invariants'
import { analyzeCircuit, type Solution } from './analyze'

function solve(circuit: Circuit): { netlist: Netlist; solution: Solution } {
  const analysis = analyzeCircuit(circuit)
  if (analysis.status !== 'solved') throw new Error(`Expected a solution, got ${JSON.stringify(analysis)}`)
  return analysis
}

/** The spec gives values to 4–6 significant figures; check we round to exactly the same digits. */
function expectRounded(actual: number | null, expected: string): void {
  const decimals = expected.includes('.') ? expected.split('.')[1].length : 0
  expect(actual?.toFixed(decimals)).toBe(expected)
}

/** Exact checks against hand-derived fractions. */
function expectExact(actual: number | null, expected: number): void {
  expect(actual).not.toBeNull()
  expect(Math.abs((actual as number) - expected)).toBeLessThanOrEqual(1e-12 * Math.max(1, Math.abs(expected)))
}

function voltageAt(netlist: Netlist, solution: Solution, name: string): number {
  const node = netlist.nodes.find((n) => n.name === name)
  if (!node) throw new Error(`No node ${name}`)
  return solution.nodeVoltages[node.index]
}

describe('test circuit 1: series-parallel', () => {
  const { netlist, solution } = solve(seriesParallel)
  const c = solution.components
  // V1's current is measured into its + terminal, so it is negative while the source delivers.
  const totalCurrent = -c.V1.current
  const parallelVoltage = c.R3.voltage

  it('matches the values in the spec', () => {
    expectRounded(parallelVoltage / totalCurrent, '4.6154') // Rp
    expectRounded(solution.equivalentResistance, '19.6154') // Req
    expectRounded(totalCurrent, '1.0196')
    expectRounded(parallelVoltage, '4.7059')
    expectRounded(c.R3.current, '0.4706')
    expectRounded(c.R4.current, '0.3137')
    expectRounded(c.R5.current, '0.2353')
  })

  it('matches the exact fractions', () => {
    expectExact(solution.equivalentResistance, 255 / 13)
    expectExact(totalCurrent, 52 / 51)
    expectExact(parallelVoltage, 240 / 51)
    expectExact(c.R3.current, 24 / 51)
    expectExact(c.R4.current, 16 / 51)
    expectExact(c.R5.current, 12 / 51)
    expectExact(c.R1.current, 52 / 51)
    // R2's terminal 0 faces V1−, and current flows from the bottom rail back to V1−.
    expectExact(c.R2.current, -52 / 51)
    expectExact(c.V1.power, -20 * (52 / 51))
  })

  it('reports node voltages relative to V1−', () => {
    expectExact(voltageAt(netlist, solution, 'C'), 20)
    expectExact(voltageAt(netlist, solution, 'D'), 0)
  })

  it('gives the series branch V1–R1–R2 a single current', () => {
    const branch = netlist.elementBranch.R1
    expect(netlist.elementBranch.V1).toBe(branch)
    expect(netlist.elementBranch.R2).toBe(branch)
    expectExact(Math.abs(solution.branchCurrents[branch]), 52 / 51)
  })
})

describe('test circuit 2: Wheatstone bridge', () => {
  const { netlist, solution } = solve(wheatstone)
  const c = solution.components
  const mA = (amps: number) => amps * 1000

  it('matches the values in the spec', () => {
    expectRounded(voltageAt(netlist, solution, 'B'), '7.4118')
    expectRounded(voltageAt(netlist, solution, 'C'), '6.8235')
    expectRounded(mA(-c.V1.current), '41.765')
    expectRounded(mA(c.R1.current), '25.882')
    expectRounded(mA(c.R2.current), '15.882')
    expectRounded(mA(c.R3.current), '24.706')
    expectRounded(mA(c.R4.current), '17.059')
    expectRounded(mA(c.R5.current), '1.176')
  })

  it('matches the exact fractions', () => {
    expectExact(voltageAt(netlist, solution, 'A'), 10)
    expectExact(voltageAt(netlist, solution, 'B'), 126 / 17)
    expectExact(voltageAt(netlist, solution, 'C'), 116 / 17)
    expectExact(voltageAt(netlist, solution, 'D'), 0)
    expectExact(-c.V1.current, 71 / 1700)
    expectExact(c.R5.current, 1 / 850)
    expectExact(solution.equivalentResistance, 17000 / 71)
  })

  it('has I5 flowing from B to C', () => {
    const branch = netlist.branches[netlist.elementBranch.R5]
    expect(netlist.nodes[branch.from].name).toBe('B')
    expect(netlist.nodes[branch.to].name).toBe('C')
    expect(solution.branchCurrents[branch.index]).toBeGreaterThan(0)
  })
})

describe('test circuit 3: two sources', () => {
  const { netlist, solution } = solve(twoSources)
  const c = solution.components

  it('matches the values in the spec', () => {
    expectRounded(voltageAt(netlist, solution, 'A'), '6.5455')
    expectRounded(c.R1.current, '1.3636')
    expectRounded(c.R2.current, '-0.2727')
    expectRounded(c.R3.current, '1.0909')
  })

  it('matches the exact fractions', () => {
    expectExact(voltageAt(netlist, solution, 'A'), 72 / 11)
    expectExact(c.R1.current, 15 / 11)
    expectExact(c.R2.current, -3 / 11)
    expectExact(c.R3.current, 12 / 11)
  })

  it('has current flowing into V2, which absorbs power', () => {
    expectExact(c.V2.current, 3 / 11)
    expect(c.V2.power).toBeGreaterThan(0)
    expect(c.V1.power).toBeLessThan(0)
  })

  it('has no single equivalent resistance', () => {
    expect(solution.sourceIds).toEqual(['V1', 'V2'])
    expect(solution.equivalentResistance).toBeNull()
  })
})

describe('circuit laws', () => {
  it.each(examples.map((e) => [e.key, e.circuit] as const))('hold for the %s example', (_, circuit) => {
    const { netlist, solution } = solve(circuit)
    expect(worstResidual(residuals(netlist, solution))).toBeLessThan(1e-12)
  })

  it('give the same currents whichever node is the reference', () => {
    const original = solve(seriesParallel)
    // Ground the top rail (node A) instead of V1−.
    const moved = solve({ ...seriesParallel, components: [...seriesParallel.components, part('GND1', 'ground', 11, 0)] })
    expect(moved.netlist.referenceReason).toBe('ground')
    for (const id of Object.keys(original.solution.components)) {
      expectExact(moved.solution.components[id].current, original.solution.components[id].current)
      expectExact(moved.solution.components[id].voltage, original.solution.components[id].voltage)
    }
  })

  it('hold for 300 random circuits', () => {
    const random = seededRandom(20261203)
    const pick = <T>(items: readonly T[]): T => items[Math.floor(random() * items.length)]
    let solved = 0
    for (let trial = 0; trial < 300; trial++) {
      const nodeCount = 2 + Math.floor(random() * 6)
      const nodes = Array.from({ length: nodeCount }, (_, i) => `n${i}`)
      const resistance = () => 10 ** (random() * 6) // 1 Ω … 1 MΩ
      const connections: Connection[] = []
      // A ring of resistors through every node has no bridges, so nothing is left open.
      nodes.forEach((n, i) => {
        connections.push([`R${connections.length + 1}`, 'resistor', { resistance: resistance() }, n, nodes[(i + 1) % nodeCount]])
      })
      for (let extra = Math.floor(random() * 4); extra > 0; extra--) {
        connections.push([`R${connections.length + 1}`, 'resistor', { resistance: resistance() }, pick(nodes), pick(nodes)])
      }
      for (let s = 1 + Math.floor(random() * 3); s > 0; s--) {
        const a = pick(nodes)
        const b = pick(nodes.filter((n) => n !== a))
        const value = (random() - 0.5) * 40
        connections.push(
          random() < 0.6
            ? [`V${connections.length + 1}`, 'voltageSource', { voltage: value }, a, b]
            : [`I${connections.length + 1}`, 'currentSource', { current: value / 1000 }, a, b],
        )
      }
      if (random() < 0.5) connections.push(['GND1', 'ground', {}, pick(nodes)])

      const analysis = analyzeCircuit(circuitFromConnections(connections))
      if (analysis.status === 'solved') {
        solved++
        expect(worstResidual(residuals(analysis.netlist, analysis.solution))).toBeLessThan(1e-9)
      } else {
        // The only way these circuits can fail is a loop of voltage sources.
        expect(analysis.status).toBe('error')
        if (analysis.status === 'error') {
          expect(['voltageSourcesConflict', 'voltageSourcesParallel']).toContain(analysis.error.code)
        }
      }
    }
    expect(solved).toBeGreaterThan(250)
  })
})
