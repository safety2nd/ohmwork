import type { Netlist } from '../netlist/types'
import type { Solution } from '../solver/analyze'
import type { Quantity, Step } from './types'

/** Read a quantity straight from the MNA solution. Null when it isn't defined (e.g. R with no current). */
export function quantityFromSolution(netlist: Netlist, solution: Solution, q: Quantity): number | null {
  const v = solution.nodeVoltages
  switch (q.kind) {
    case 'nodeVoltage':
      return v[q.node]
    case 'voltage':
      return v[q.from] - v[q.to]
    case 'current':
      return currentInto(netlist, solution, q.componentIds, q.from)
    case 'resistance': {
      const current = currentInto(netlist, solution, q.componentIds, q.from)
      if (Math.abs(current) <= TOLERANCE * scales(solution).current) return null
      return (v[q.from] - v[q.to]) / current
    }
    case 'equivalentResistance':
      return solution.equivalentResistance
  }
}

/** Sum of the currents flowing from `node` into the given components. */
function currentInto(netlist: Netlist, solution: Solution, componentIds: readonly string[], node: number): number {
  let total = 0
  for (const id of componentIds) {
    const nodes = netlist.componentNodes[id]
    const current = solution.components[id]?.current ?? 0
    if (nodes[0] === node) total += current
    if (nodes[1] === node) total -= current
  }
  return total
}

export interface Mismatch {
  readonly stepIndex: number
  readonly quantity: Quantity
  readonly stepValue: number
  readonly solverValue: number | null
}

const TOLERANCE = 1e-9

/** The largest node voltage and component current in the circuit. */
function scales(solution: Solution): { voltage: number; current: number } {
  return {
    voltage: Math.max(1e-300, ...solution.nodeVoltages.map(Math.abs)),
    current: Math.max(1e-300, ...Object.values(solution.components).map((c) => Math.abs(c.current))),
  }
}

/**
 * Every number a step works out must agree with the solver to within 1e-9, measured against the
 * size of the circuit's voltages and currents: 1e-9 of the largest node voltage for a voltage, 1e-9
 * of the largest current for a current. The solver's own rounding error scales the same way (a
 * small current is a difference of two large node voltages), so a tighter, purely relative test
 * would flag the solver rather than the steps. Resistances (V / I) combine both allowances.
 */
export function checkSteps(netlist: Netlist, solution: Solution, steps: readonly Step[]): Mismatch[] {
  const scale = scales(solution)
  const mismatches: Mismatch[] = []
  steps.forEach((step, stepIndex) => {
    for (const { quantity, value } of step.results) {
      const solverValue = quantityFromSolution(netlist, solution, quantity)
      if (solverValue === null) {
        // Only a resistance can be undefined (no current through the group); its formula value stands.
        if (quantity.kind === 'resistance') continue
        mismatches.push({ stepIndex, quantity, stepValue: value, solverValue })
        continue
      }
      const size = Math.max(Math.abs(value), Math.abs(solverValue))
      let tolerance: number
      switch (quantity.kind) {
        case 'nodeVoltage':
        case 'voltage':
          tolerance = TOLERANCE * Math.max(size, scale.voltage)
          break
        case 'current':
          tolerance = TOLERANCE * Math.max(size, scale.current)
          break
        case 'resistance': {
          const { componentIds, from, to } = quantity
          const v = Math.abs(quantityFromSolution(netlist, solution, { kind: 'voltage', from, to }) ?? 0)
          const i = Math.abs(quantityFromSolution(netlist, solution, { kind: 'current', componentIds, from, to }) ?? 0)
          const relative = (v > 0 ? scale.voltage / v : 0) + scale.current / i
          tolerance = TOLERANCE * size * Math.max(1, relative)
          break
        }
        case 'equivalentResistance':
          tolerance = TOLERANCE * size
          break
      }
      if (!(Math.abs(value - solverValue) <= tolerance)) {
        mismatches.push({ stepIndex, quantity, stepValue: value, solverValue })
      }
    }
  })
  return mismatches
}
