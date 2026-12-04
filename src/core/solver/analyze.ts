import { circuitError, type CircuitError } from '../errors'
import { defaultRegistry } from '../model/components'
import type { Registry } from '../model/registry'
import type { Circuit } from '../model/types'
import { buildNetlist, findElement } from '../netlist/extract'
import type { Netlist } from '../netlist/types'
import { checkComponents, checkTopology } from '../netlist/validate'
import { elementCurrent, solveMna, type MnaSystem } from './mna'
import { realScalar } from './scalar'

export interface ComponentResult {
  /** v(terminal 0) − v(terminal 1), in volts. */
  readonly voltage: number
  /** Current entering terminal 0 and leaving terminal 1, in amperes. */
  readonly current: number
  /** voltage × current, in watts: positive when the part absorbs power, negative when it delivers it. */
  readonly power: number
}

export interface Solution {
  /** Voltage of every node relative to the reference, indexed like netlist.nodes. */
  readonly nodeVoltages: readonly number[]
  /** Results for every element, keyed by component id. Ground symbols are not included. */
  readonly components: Readonly<Record<string, ComponentResult>>
  /** Current of every branch, indexed like netlist.branches; positive means from → to. */
  readonly branchCurrents: readonly number[]
  readonly sourceIds: readonly string[]
  /** Resistance seen by the source, for circuits with exactly one source; otherwise null. */
  readonly equivalentResistance: number | null
  /** The MNA system and its solution, for display. */
  readonly system: MnaSystem<number>
  readonly unknownValues: readonly number[]
}

export type Analysis =
  | { readonly status: 'empty' }
  | { readonly status: 'error'; readonly error: CircuitError; readonly netlist: Netlist | null }
  | { readonly status: 'solved'; readonly netlist: Netlist; readonly solution: Solution }

/** Check, build the netlist and solve: the one call the UI needs after every edit. */
export function analyzeCircuit(circuit: Circuit, registry: Registry = defaultRegistry): Analysis {
  if (circuit.components.length === 0) return { status: 'empty' }

  const componentError = checkComponents(circuit, registry)
  if (componentError) return { status: 'error', error: componentError, netlist: null }

  const netlist = buildNetlist(circuit, registry)
  const topologyError = checkTopology(netlist)
  if (topologyError) return { status: 'error', error: topologyError, netlist }

  const solution = solveNetlist(netlist)
  if (!solution) return { status: 'error', error: circuitError('singular'), netlist }
  return { status: 'solved', netlist, solution }
}

/** Solve a netlist with real numbers (DC). Returns null when the system is singular. */
export function solveNetlist(netlist: Netlist): Solution | null {
  const mna = solveMna(netlist, realScalar)
  if (!mna) return null

  const components: Record<string, ComponentResult> = {}
  for (const element of netlist.elements) {
    const current = elementCurrent(element, mna, realScalar)
    const voltage =
      element.nodes.length >= 2 ? mna.nodeVoltages[element.nodes[0]] - mna.nodeVoltages[element.nodes[1]] : 0
    components[element.componentId] = { voltage, current, power: voltage * current }
  }

  const branchCurrents = netlist.branches.map((branch) => {
    const first = branch.elements[0]
    return first.sign * components[first.componentId].current
  })

  const sourceIds = netlist.elements
    .filter((e) => e.def.kind === 'voltageSource' || e.def.kind === 'currentSource')
    .map((e) => e.componentId)

  return {
    nodeVoltages: mna.nodeVoltages,
    components,
    branchCurrents,
    sourceIds,
    equivalentResistance: sourceIds.length === 1 ? equivalentResistance(netlist, sourceIds[0]) : null,
    system: mna.system,
    unknownValues: mna.values,
  }
}

/**
 * Resistance seen between the terminals of a component, with that component removed. Measured
 * by pushing a 1 A test current in at terminal 0 and out at terminal 1. Returns null when the
 * rest of the circuit holds other sources (switching those off belongs to Thevenin analysis).
 */
export function equivalentResistance(netlist: Netlist, componentId: string): number | null {
  const element = findElement(netlist, componentId)
  if (!element || element.nodes.length !== 2) return null
  const [a, b] = element.nodes
  if (a === b) return 0
  const others = netlist.elements.filter(
    (e) => e.componentId !== componentId && (e.def.kind === 'voltageSource' || e.def.kind === 'currentSource'),
  )
  if (others.length > 0) return null
  const mna = solveMna(netlist, realScalar, {
    exclude: new Set([componentId]),
    injections: [
      { node: a, current: 1 },
      { node: b, current: -1 },
    ],
  })
  return mna ? mna.nodeVoltages[a] - mna.nodeVoltages[b] : null
}
