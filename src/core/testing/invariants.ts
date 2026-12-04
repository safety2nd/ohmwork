/**
 * Test support: how far a solution is from satisfying the circuit laws. If KCL holds at every
 * node and every element obeys its own equation, the solution is the (unique) right one.
 */
import type { Netlist } from '../netlist/types'
import type { Solution } from '../solver/analyze'

export interface Residuals {
  /** Largest KCL imbalance at any node, relative to the largest element current. */
  readonly kcl: number
  /** Largest |V − I·R| relative to the voltage, for resistive elements. */
  readonly ohm: number
  /** Largest mismatch between a source's value and what it actually imposes. */
  readonly sources: number
  /** |Σ P| relative to Σ |P| (Tellegen: power delivered equals power absorbed). */
  readonly power: number
  /** Largest disagreement between a branch current and the elements in that branch. */
  readonly branches: number
  /** |V| at the reference node. */
  readonly reference: number
}

export function residuals(netlist: Netlist, solution: Solution): Residuals {
  const results = solution.components
  const currentScale = Math.max(1e-300, ...netlist.elements.map((e) => Math.abs(results[e.componentId].current)))

  const imbalance = new Array<number>(netlist.nodes.length).fill(0)
  let ohm = 0
  let sources = 0
  for (const e of netlist.elements) {
    const { current, voltage } = results[e.componentId]
    imbalance[e.nodes[0]] += current
    imbalance[e.nodes[1]] -= current
    const expectedVoltage = solution.nodeVoltages[e.nodes[0]] - solution.nodeVoltages[e.nodes[1]]
    ohm = Math.max(ohm, Math.abs(voltage - expectedVoltage) / Math.max(1, Math.abs(voltage)))
    if (e.def.resistance) {
      const r = e.def.resistance(e.params)
      ohm = Math.max(ohm, Math.abs(voltage - current * r) / Math.max(1e-12, Math.abs(voltage)))
    }
    const value = e.def.sourceValue?.(e.params)
    if (e.def.kind === 'voltageSource' && value !== undefined) {
      sources = Math.max(sources, Math.abs(voltage - value) / Math.max(1, Math.abs(value)))
    }
    if (e.def.kind === 'currentSource' && value !== undefined) {
      sources = Math.max(sources, Math.abs(current - value) / Math.max(1e-12, Math.abs(value)))
    }
  }
  const kcl = Math.max(0, ...imbalance.map((v) => Math.abs(v) / currentScale))

  const powers = netlist.elements.map((e) => results[e.componentId].power)
  const totalPower = powers.reduce((s, p) => s + p, 0)
  const powerScale = Math.max(1e-300, powers.reduce((s, p) => s + Math.abs(p), 0))

  let branches = 0
  netlist.branches.forEach((b, i) => {
    for (const e of b.elements) {
      const diff = Math.abs(e.sign * results[e.componentId].current - solution.branchCurrents[i])
      branches = Math.max(branches, diff / currentScale)
    }
  })

  return {
    kcl,
    ohm,
    sources,
    power: Math.abs(totalPower) / powerScale,
    branches,
    reference: netlist.reference >= 0 ? Math.abs(solution.nodeVoltages[netlist.reference]) : 0,
  }
}

export function worstResidual(r: Residuals): number {
  return Math.max(r.kcl, r.ohm, r.sources, r.power, r.branches, r.reference)
}
