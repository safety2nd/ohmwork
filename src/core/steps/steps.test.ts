import katex from 'katex'
import { describe, expect, it } from 'vitest'
import { strings } from '../../i18n'
import { seriesParallel, twoSources, wheatstone } from '../examples'
import type { Circuit } from '../model/types'
import type { Netlist } from '../netlist/types'
import { analyzeCircuit, type Solution } from '../solver/analyze'
import { circuitFromConnections, seededRandom, type Connection } from '../testing/connections'
import { checkSteps, generateSteps, planNodal, type Quantity, type Step, type StepsResult } from '.'

interface Explained {
  netlist: Netlist
  solution: Solution
  result: StepsResult
}

/** Solve, explain, and check the explanation: numbers agree with MNA, LaTeX renders, ids exist. */
function explain(circuit: Circuit): Explained {
  const analysis = analyzeCircuit(circuit)
  if (analysis.status !== 'solved') throw new Error(`Expected a solution, got ${JSON.stringify(analysis)}`)
  const result = generateSteps(analysis.netlist, analysis.solution)
  if (!result) throw new Error('Expected steps')
  expect(checkSteps(analysis.netlist, analysis.solution, result.steps)).toEqual([])

  const ids = new Set([...circuit.components.map((c) => c.id), ...circuit.wires.map((w) => w.id)])
  for (const step of result.steps) {
    expect(step.title.length).toBeGreaterThan(0)
    for (const latex of [step.formulaLatex, step.substitutedLatex, step.resultLatex]) {
      if (latex) expect(() => katex.renderToString(latex, { throwOnError: true })).not.toThrow()
    }
    expect(step.formulaLatex || step.substitutedLatex || step.resultLatex).not.toBe('')
    for (const id of step.highlightIds) expect(ids).toContain(id)
  }
  return { ...analysis, result }
}

/** The value a step works out for a quantity matching the predicate. */
function valueOf(steps: readonly Step[], match: (q: Quantity) => boolean): number {
  const found = steps.flatMap((s) => s.results).find((r) => match(r.quantity))
  if (!found) throw new Error('No step works out that quantity')
  return found.value
}

const isCurrentThrough = (id: string) => (q: Quantity) =>
  q.kind === 'current' && q.componentIds.length === 1 && q.componentIds[0] === id

function nodeIndex(netlist: Netlist, name: string): number {
  const node = netlist.nodes.find((n) => n.name === name)
  if (!node) throw new Error(`No node ${name}`)
  return node.index
}

const allLatex = (steps: readonly Step[]) =>
  steps.map((s) => `${s.formulaLatex} ${s.substitutedLatex} ${s.resultLatex}`).join('\n')

describe('test circuit 1: series-parallel uses reduction', () => {
  const { netlist, result } = explain(seriesParallel)
  const steps = result.steps

  it('uses the reduction generator', () => {
    expect(result.method).toBe('reduction')
  })

  it('collapses one group per step, then applies Ohm’s law, then expands back', () => {
    expect(steps.map((s) => s.title)).toEqual([
      'R3, R4 and R5 are in parallel',
      'R1, Rp and R2 are in series',
      "Total current from V1 (Ohm's law)",
      'Voltage across R1 (voltage divider)',
      'Voltage across Rp (voltage divider)',
      'Voltage across R2 (voltage divider)',
      'Current through R3 (current divider)',
      'Current through R4 (current divider)',
      'Current through R5 (current divider)',
    ])
  })

  it('works out the values in the spec', () => {
    const parallel = (q: Quantity) => q.kind === 'resistance' && q.componentIds.join() === 'R3,R4,R5'
    expect(valueOf(steps, parallel)).toBeCloseTo(60 / 13, 12) // Rp = 4.6154 Ω
    expect(valueOf(steps, (q) => q.kind === 'equivalentResistance')).toBeCloseTo(255 / 13, 12) // Req = 19.6154 Ω
    expect(valueOf(steps, isCurrentThrough('V1'))).toBeCloseTo(52 / 51, 12) // Itot = 1.0196 A
    const a = nodeIndex(netlist, 'A')
    const b = nodeIndex(netlist, 'B')
    expect(valueOf(steps, (q) => q.kind === 'voltage' && q.from === a && q.to === b)).toBeCloseTo(240 / 51, 12)
    expect(valueOf(steps, isCurrentThrough('R3'))).toBeCloseTo(24 / 51, 12)
    expect(valueOf(steps, isCurrentThrough('R4'))).toBeCloseTo(16 / 51, 12)
    expect(valueOf(steps, isCurrentThrough('R5'))).toBeCloseTo(12 / 51, 12)
  })

  it('shows values to 3 significant figures with SI prefixes', () => {
    const latex = allLatex(steps)
    for (const shown of ['4.62', '19.6', '1.02', '4.71', '471\\,\\mathrm{mA}', '314\\,\\mathrm{mA}', '235\\,\\mathrm{mA}']) {
      expect(latex).toContain(shown)
    }
    expect(steps[0].resultLatex).toBe('R_{\\mathrm{p}} = 4.62\\,\\mathrm{\\Omega}')
    expect(steps[1].resultLatex).toBe('R_{\\mathrm{eq}} = 19.6\\,\\mathrm{\\Omega}')
  })

  it('highlights the parts each step is about', () => {
    expect(steps[0].highlightIds).toEqual(['R3', 'R4', 'R5'])
    expect(steps[2].highlightIds).toContain('V1')
    expect(steps[6].highlightIds).toEqual(['R3'])
  })
})

describe('test circuit 2: Wheatstone bridge falls back to nodal', () => {
  const { netlist, solution, result } = explain(wheatstone)
  const steps = result.steps

  it('uses the nodal generator', () => {
    expect(result.method).toBe('nodal')
  })

  it('takes the ground as reference, fixes V_A from the source, and writes KCL at B and C', () => {
    expect(steps[0].title).toBe(strings.steps.referenceGround('D'))
    expect(steps[1].title).toBe(strings.steps.knownNode('A', 'V1'))
    expect(steps[2].title).toBe(strings.steps.kcl('B'))
    expect(steps[3].title).toBe(strings.steps.kcl('C'))
    expect(steps[4].title).toBe(strings.steps.system)
    expect(steps[5].title).toBe(strings.steps.solveMany)
  })

  it('works out the values in the spec', () => {
    const b = nodeIndex(netlist, 'B')
    const c = nodeIndex(netlist, 'C')
    expect(valueOf(steps, (q) => q.kind === 'nodeVoltage' && q.node === b)).toBeCloseTo(126 / 17, 12)
    expect(valueOf(steps, (q) => q.kind === 'nodeVoltage' && q.node === c)).toBeCloseTo(116 / 17, 12)
    expect(valueOf(steps, isCurrentThrough('V1'))).toBeCloseTo(71 / 1700, 12)
    expect(valueOf(steps, isCurrentThrough('R1'))).toBeCloseTo(44 / 1700, 12)
    expect(valueOf(steps, isCurrentThrough('R2'))).toBeCloseTo(27 / 1700, 12)
    expect(valueOf(steps, isCurrentThrough('R3'))).toBeCloseTo(126 / 5100, 12)
    expect(valueOf(steps, isCurrentThrough('R4'))).toBeCloseTo(116 / 6800, 12)
    expect(valueOf(steps, isCurrentThrough('R5'))).toBeCloseTo(1 / 850, 12)
    expect(solution.nodeVoltages[b]).toBeCloseTo(126 / 17, 12)
  })

  it('shows I5 flowing from B to C', () => {
    const r5 = steps.find((s) => s.title === strings.steps.branchCurrent('R5')) as Step
    expect(r5.resultLatex).toContain('1.18\\,\\mathrm{mA}')
    expect(r5.resultLatex).toContain('(\\mathrm{B} \\to \\mathrm{C})')
    const q = r5.results[0].quantity
    expect(q.kind === 'current' && netlist.nodes[q.from].name === 'B' && netlist.nodes[q.to].name === 'C').toBe(true)
  })

  it('writes KCL at B with the expected terms', () => {
    expect(steps[2].formulaLatex).toBe(
      '\\frac{V_{\\mathrm{B}} - V_{\\mathrm{A}}}{R_{1}} + \\frac{V_{\\mathrm{B}}}{R_{3}} + \\frac{V_{\\mathrm{B}} - V_{\\mathrm{C}}}{R_{5}} = 0',
    )
    expect(steps[2].substitutedLatex).toBe(
      '\\frac{V_{\\mathrm{B}} - 10}{100} + \\frac{V_{\\mathrm{B}}}{300} + \\frac{V_{\\mathrm{B}} - V_{\\mathrm{C}}}{500} = 0',
    )
    expect(steps[2].resultLatex).toBe('0.0153\\,V_{\\mathrm{B}} - 0.002\\,V_{\\mathrm{C}} = 0.1')
  })

  it('gets the source current from KCL at node A', () => {
    const last = steps[steps.length - 1]
    expect(last.title).toBe(strings.steps.sourceKcl('V1', 'A'))
    expect(last.formulaLatex).toBe('I_{\\mathrm{V1}} = I_{\\mathrm{R1}} + I_{\\mathrm{R2}}')
    expect(last.resultLatex).toContain('41.8\\,\\mathrm{mA}')
  })
})

describe('test circuit 3: two sources use nodal', () => {
  const { netlist, result } = explain(twoSources)
  const steps = result.steps

  it('uses the nodal generator', () => {
    expect(result.method).toBe('nodal')
  })

  it('needs only one KCL equation, at A', () => {
    expect(steps.filter((s) => s.title.startsWith("Kirchhoff's current law at node")).map((s) => s.title)).toEqual([
      strings.steps.kcl('A'),
    ])
    const solve = steps.find((s) => s.title === strings.steps.solveOne('A')) as Step
    expect(solve.resultLatex).toBe('V_{\\mathrm{A}} = 6.55\\,\\mathrm{V}')
  })

  it('works out the values in the spec', () => {
    const a = nodeIndex(netlist, 'A')
    expect(valueOf(steps, (q) => q.kind === 'nodeVoltage' && q.node === a)).toBeCloseTo(72 / 11, 12)
    expect(valueOf(steps, isCurrentThrough('R1'))).toBeCloseTo(15 / 11, 12)
    expect(valueOf(steps, isCurrentThrough('R2'))).toBeCloseTo(3 / 11, 12)
    expect(valueOf(steps, isCurrentThrough('R3'))).toBeCloseTo(12 / 11, 12)
  })

  it('shows the current flowing into V2 at its + terminal', () => {
    const r2 = steps.find((s) => s.title === strings.steps.branchCurrent('R2')) as Step
    expect(r2.resultLatex).toContain('(\\mathrm{A} \\to \\mathrm{C})')
    const v2 = steps.find((s) => s.title === strings.steps.sourceInSeries('V2', 'R2')) as Step
    // Through V2 from its + node (C) to its − node (D): V2 is being charged.
    expect(v2.resultLatex).toContain('(\\mathrm{C} \\to \\mathrm{D})')
  })
})

describe('reduction', () => {
  it('handles a single resistor: just Ohm’s law', () => {
    const { result } = explain(
      circuitFromConnections([
        ['V1', 'voltageSource', { voltage: 9 }, 'a', 'b'],
        ['R1', 'resistor', { resistance: 450 }, 'a', 'b'],
      ]),
    )
    expect(result.method).toBe('reduction')
    expect(result.steps.map((s) => s.title)).toEqual([strings.steps.totalCurrent('V1')])
    expect(result.steps[0].resultLatex).toContain('20\\,\\mathrm{mA}')
  })

  it('handles resistors straight across the source', () => {
    const { result } = explain(
      circuitFromConnections([
        ['V1', 'voltageSource', { voltage: 12 }, 'a', 'gnd'],
        ['R1', 'resistor', { resistance: 6 }, 'a', 'gnd'],
        ['R2', 'resistor', { resistance: 3 }, 'a', 'gnd'],
      ]),
    )
    expect(result.method).toBe('reduction')
    // Two resistors in parallel use product over sum.
    expect(result.steps[0].formulaLatex).toBe('R_{\\mathrm{eq}} = \\frac{R_{1}\\,R_{2}}{R_{1} + R_{2}}')
    expect(result.steps[0].resultLatex).toContain('2\\,\\mathrm{\\Omega}')
  })

  it('numbers the intermediate groups when there are several of a kind', () => {
    // V1 — (R1 ∥ R2) — (R3 ∥ R4) — back to V1
    const { result } = explain(
      circuitFromConnections([
        ['V1', 'voltageSource', { voltage: 10 }, 'a', 'gnd'],
        ['R1', 'resistor', { resistance: 10 }, 'a', 'x'],
        ['R2', 'resistor', { resistance: 10 }, 'a', 'x'],
        ['R3', 'resistor', { resistance: 20 }, 'x', 'gnd'],
        ['R4', 'resistor', { resistance: 20 }, 'x', 'gnd'],
      ]),
    )
    expect(result.method).toBe('reduction')
    expect(result.steps.slice(0, 3).map((s) => s.title)).toEqual([
      'R1 and R2 are in parallel',
      'R3 and R4 are in parallel',
      'Rp1 and Rp2 are in series',
    ])
  })

  it('reduces a ladder: series inside parallel inside series', () => {
    const { result } = explain(
      circuitFromConnections([
        ['V1', 'voltageSource', { voltage: 24 }, 'in', 'gnd'],
        ['R1', 'resistor', { resistance: 1000 }, 'in', 'a'],
        ['R2', 'resistor', { resistance: 2000 }, 'a', 'gnd'],
        ['R3', 'resistor', { resistance: 1000 }, 'a', 'b'],
        ['R4', 'resistor', { resistance: 1000 }, 'b', 'gnd'],
      ]),
    )
    expect(result.method).toBe('reduction')
    expect(result.steps.slice(0, 3).map((s) => s.title)).toEqual([
      'R3 and R4 are in series',
      'R2 and Rs are in parallel',
      'R1 and Rp are in series',
    ])
  })

  it('works with a current source: the voltage comes from Ohm’s law', () => {
    const { result } = explain(
      circuitFromConnections([
        ['I1', 'currentSource', { current: 0.002 }, 'gnd', 'a'],
        ['R1', 'resistor', { resistance: 1000 }, 'a', 'gnd'],
        ['R2', 'resistor', { resistance: 1000 }, 'a', 'gnd'],
      ]),
    )
    expect(result.method).toBe('reduction')
    expect(result.steps[1].title).toBe(strings.steps.sourceVoltage('I1'))
    expect(result.steps[1].resultLatex).toBe('V_{\\mathrm{I1}} = 1\\,\\mathrm{V}')
  })

  it('keeps signs consistent with a negative source', () => {
    const { result } = explain(
      circuitFromConnections([
        ['V1', 'voltageSource', { voltage: -5 }, 'a', 'gnd'],
        ['R1', 'resistor', { resistance: 10 }, 'a', 'b'],
        ['R2', 'resistor', { resistance: 15 }, 'b', 'gnd'],
      ]),
    )
    expect(result.method).toBe('reduction')
  })
})

describe('nodal', () => {
  it('uses a supernode for a voltage source between two unknown nodes', () => {
    const { result } = explain(
      circuitFromConnections([
        ['I1', 'currentSource', { current: 0.01 }, 'gnd', 'a'],
        ['R1', 'resistor', { resistance: 100 }, 'a', 'gnd'],
        ['V1', 'voltageSource', { voltage: 5 }, 'b', 'a'],
        ['R2', 'resistor', { resistance: 200 }, 'b', 'gnd'],
        ['GND1', 'ground', {}, 'gnd'],
      ]),
    )
    expect(result.method).toBe('nodal')
    const titles = result.steps.map((s) => s.title)
    expect(titles.some((t) => t.includes('supernode'))).toBe(true)
    expect(titles).toContain(strings.steps.supernodeConstraint('V1'))
    expect(titles).toContain(strings.steps.system)
  })

  it('follows a chain of voltage sources from the reference', () => {
    const { result } = explain(
      circuitFromConnections([
        ['V1', 'voltageSource', { voltage: 5 }, 'a', 'gnd'],
        ['V2', 'voltageSource', { voltage: 3 }, 'b', 'a'],
        ['R1', 'resistor', { resistance: 100 }, 'b', 'gnd'],
        ['R2', 'resistor', { resistance: 100 }, 'a', 'gnd'],
        ['GND1', 'ground', {}, 'gnd'],
      ]),
    )
    const known = result.steps.filter((s) => s.title.includes('sets the voltage'))
    expect(known).toHaveLength(2)
    expect(known[1].substitutedLatex).toBe('V_{\\mathrm{B}} = 5\\,\\mathrm{V} + 3\\,\\mathrm{V}')
  })

  it('puts current sources into KCL with the right sign', () => {
    // Two sources so reduction doesn't apply.
    const { netlist, result } = explain(
      circuitFromConnections([
        ['I1', 'currentSource', { current: 0.003 }, 'gnd', 'a'],
        ['R1', 'resistor', { resistance: 1000 }, 'a', 'gnd'],
        ['R2', 'resistor', { resistance: 1000 }, 'a', 'b'],
        ['I2', 'currentSource', { current: 0.001 }, 'b', 'gnd'],
        ['R3', 'resistor', { resistance: 500 }, 'b', 'gnd'],
        ['GND1', 'ground', {}, 'gnd'],
      ]),
    )
    const nameAt = (id: string, terminal: number) => netlist.nodes[netlist.componentNodes[id][terminal]].name
    // I1 pushes current into its head node, so it appears as −I1 among the currents leaving it.
    const atHeadOfI1 = result.steps.find((s) => s.title === strings.steps.kcl(nameAt('I1', 1))) as Step
    expect(atHeadOfI1.formulaLatex).toMatch(/(^-|- )I_\{1\}/)
    // I2 draws current out of its tail node: +I2.
    const atTailOfI2 = result.steps.find((s) => s.title === strings.steps.kcl(nameAt('I2', 0))) as Step
    expect(atTailOfI2.formulaLatex).toContain('+ I_{2}')
  })

  it('explains a shorted resistor', () => {
    const { result } = explain(
      circuitFromConnections([
        ['V1', 'voltageSource', { voltage: 5 }, 'a', 'gnd'],
        ['R1', 'resistor', { resistance: 100 }, 'a', 'gnd'],
        ['R2', 'resistor', { resistance: 100 }, 'a', 'a'],
      ]),
    )
    expect(result.method).toBe('nodal')
    expect(result.steps.map((s) => s.title)).toContain(strings.steps.shorted('R2', 'A'))
  })

  it('explains the reference when there is no ground and no voltage source', () => {
    const { result } = explain(
      circuitFromConnections([
        ['I1', 'currentSource', { current: 0.001 }, 'a', 'b'],
        ['R1', 'resistor', { resistance: 100 }, 'b', 'a'],
        ['I2', 'currentSource', { current: 0.002 }, 'a', 'b'],
      ]),
    )
    expect(result.steps[0].title).toContain('where current enters I1')
  })

  it('writes equations the solver’s node voltages satisfy', () => {
    for (const circuit of [wheatstone, twoSources]) {
      const analysis = analyzeCircuit(circuit)
      if (analysis.status !== 'solved') throw new Error('unsolved')
      const v = analysis.solution.nodeVoltages
      for (const row of planNodal(analysis.netlist).rows) {
        let lhs = 0
        for (const [node, c] of row.coefficients) lhs += c * v[node]
        expect(lhs).toBeCloseTo(row.rhs, 12)
      }
    }
  })
})

describe('checkSteps', () => {
  it('catches a step whose number is off by more than 1e-9 of the circuit scale', () => {
    const analysis = analyzeCircuit(seriesParallel)
    if (analysis.status !== 'solved') throw new Error('unsolved')
    const steps = generateSteps(analysis.netlist, analysis.solution)?.steps ?? []
    const nudge = (factor: number) =>
      steps.map((s, i) => (i === 6 ? { ...s, results: s.results.map((r) => ({ ...r, value: r.value * factor })) } : s))
    // I3 is 0.47 A in a circuit whose largest current is 1.02 A.
    expect(checkSteps(analysis.netlist, analysis.solution, nudge(1 + 1e-8))).not.toEqual([])
    expect(checkSteps(analysis.netlist, analysis.solution, nudge(1 + 1e-12))).toEqual([])
  })
})

describe('random circuits', () => {
  const random = seededRandom(31337)
  const pick = <T>(items: readonly T[]): T => items[Math.floor(random() * items.length)]
  const resistance = () => Math.round(10 ** (random() * 5) * 10) / 10

  it('every solved circuit gets steps that agree with the solver', () => {
    for (let trial = 0; trial < 200; trial++) {
      const nodes = Array.from({ length: 2 + Math.floor(random() * 5) }, (_, i) => `n${i}`)
      const connections: Connection[] = nodes.map(
        (n, i) => [`R${i + 1}`, 'resistor', { resistance: resistance() }, n, nodes[(i + 1) % nodes.length]] as const,
      )
      for (let extra = Math.floor(random() * 4); extra > 0; extra--) {
        connections.push([`R${connections.length + 1}`, 'resistor', { resistance: resistance() }, pick(nodes), pick(nodes)])
      }
      for (let s = 1 + Math.floor(random() * 3); s > 0; s--) {
        const a = pick(nodes)
        const b = pick(nodes.filter((n) => n !== a))
        connections.push(
          random() < 0.6
            ? [`V${connections.length + 1}`, 'voltageSource', { voltage: Math.round((random() - 0.3) * 30) }, a, b]
            : [`I${connections.length + 1}`, 'currentSource', { current: Math.round((random() - 0.3) * 50) / 1000 }, a, b],
        )
      }
      if (random() < 0.5) connections.push(['GND1', 'ground', {}, pick(nodes)])
      const circuit = circuitFromConnections(connections)
      if (analyzeCircuit(circuit).status !== 'solved') continue
      explain(circuit)
    }
  }, 30_000) // renders every formula with KaTeX: under a second normally, more on a slow CI runner

  it('every single-source series-parallel circuit uses reduction', () => {
    for (let trial = 0; trial < 100; trial++) {
      let nodeCount = 0
      let resistorCount = 0
      const connections: Connection[] = []
      // Build a random series-parallel network between nodes a and b.
      const network = (a: string, b: string, depth: number): void => {
        const choice = depth > 3 ? 0 : random()
        if (choice < 0.4) {
          connections.push([`R${++resistorCount}`, 'resistor', { resistance: resistance() }, a, b])
        } else if (choice < 0.7) {
          const middle = `m${nodeCount++}`
          network(a, middle, depth + 1)
          network(middle, b, depth + 1)
        } else {
          network(a, b, depth + 1)
          network(a, b, depth + 1)
        }
      }
      network('top', 'bottom', 0)
      connections.unshift(
        random() < 0.7
          ? ['V1', 'voltageSource', { voltage: 1 + Math.round(random() * 20) }, 'top', 'bottom']
          : ['I1', 'currentSource', { current: 0.01 }, 'bottom', 'top'],
      )
      const { result } = explain(circuitFromConnections(connections))
      expect(result.method).toBe('reduction')
    }
  }, 30_000)
})
