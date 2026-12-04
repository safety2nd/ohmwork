import type { ResultContext, StampContext } from '../model/registry'
import type { NetElement, Netlist } from '../netlist/types'
import { solveLinear } from './linear'
import type { Scalar } from './scalar'

/** What each row/column of the MNA system stands for. */
export type Unknown =
  | { readonly kind: 'nodeVoltage'; readonly node: number }
  | { readonly kind: 'branchCurrent'; readonly componentId: string; readonly index: number }

export interface MnaSystem<T> {
  readonly unknowns: readonly Unknown[]
  readonly matrix: readonly (readonly T[])[]
  readonly rhs: readonly T[]
}

export interface MnaLayout {
  /** Row of each node's voltage, or -1 for the reference node. */
  readonly nodeRow: readonly number[]
  /** Rows of each element's extra unknowns. */
  readonly extraRows: ReadonlyMap<string, readonly number[]>
}

export interface AssembleOptions<T> {
  /** Elements to leave out, e.g. the source when measuring the resistance it sees. */
  readonly exclude?: ReadonlySet<string>
  /** Currents pushed into nodes from outside, e.g. a 1 A test current. */
  readonly injections?: readonly { readonly node: number; readonly current: T }[]
}

/**
 * Build the modified nodal analysis system.
 * Rows for node voltages state KCL (currents leaving the node through elements = currents
 * injected into it); extra rows are the elements' own equations, such as v+ − v− = V.
 */
export function assembleMna<T>(
  netlist: Netlist,
  scalar: Scalar<T>,
  options: AssembleOptions<T> = {},
): { system: MnaSystem<T>; layout: MnaLayout } {
  const exclude = options.exclude ?? new Set<string>()
  const unknowns: Unknown[] = []
  const nodeRow = netlist.nodes.map((node) => {
    if (node.index === netlist.reference) return -1
    unknowns.push({ kind: 'nodeVoltage', node: node.index })
    return unknowns.length - 1
  })
  const extraRows = new Map<string, number[]>()
  const included = netlist.elements.filter((e) => !exclude.has(e.componentId))
  for (const e of included) {
    const rows: number[] = []
    for (let k = 0; k < e.def.extraUnknowns; k++) {
      unknowns.push({ kind: 'branchCurrent', componentId: e.componentId, index: k })
      rows.push(unknowns.length - 1)
    }
    extraRows.set(e.componentId, rows)
  }

  const n = unknowns.length
  const matrix: T[][] = Array.from({ length: n }, () => new Array<T>(n).fill(scalar.zero))
  const rhs: T[] = new Array<T>(n).fill(scalar.zero)
  const add = (row: number, col: number, value: T): void => {
    if (row < 0 || col < 0) return
    matrix[row][col] = scalar.add(matrix[row][col], value)
  }
  const addRhs = (row: number, value: T): void => {
    if (row < 0) return
    rhs[row] = scalar.add(rhs[row], value)
  }

  for (const e of included) {
    const rows = extraRows.get(e.componentId) ?? []
    const ctx: StampContext<T> = {
      scalar,
      params: e.params,
      node: (terminal) => nodeRow[e.nodes[terminal]],
      extra: (k) => rows[k],
      add,
      addRhs,
    }
    e.def.stamp(ctx)
  }
  for (const injection of options.injections ?? []) addRhs(nodeRow[injection.node], injection.current)

  return { system: { unknowns, matrix, rhs }, layout: { nodeRow, extraRows } }
}

export interface MnaSolution<T> {
  readonly system: MnaSystem<T>
  readonly layout: MnaLayout
  /** Values of the unknowns, in the order of system.unknowns. */
  readonly values: readonly T[]
  /** Voltage of every node (the reference node is zero). */
  readonly nodeVoltages: readonly T[]
}

/** Assemble and solve. Returns null when the system is singular. */
export function solveMna<T>(netlist: Netlist, scalar: Scalar<T>, options: AssembleOptions<T> = {}): MnaSolution<T> | null {
  const { system, layout } = assembleMna(netlist, scalar, options)
  const values = solveLinear(scalar, system.matrix, system.rhs)
  if (!values) return null
  const nodeVoltages = layout.nodeRow.map((row) => (row < 0 ? scalar.zero : values[row]))
  return { system, layout, values, nodeVoltages }
}

/** Current through an element, entering terminal 0 and leaving terminal 1. */
export function elementCurrent<T>(element: NetElement, solution: MnaSolution<T>, scalar: Scalar<T>): T {
  const rows = solution.layout.extraRows.get(element.componentId) ?? []
  const ctx: ResultContext<T> = {
    scalar,
    params: element.params,
    voltage: (terminal) => solution.nodeVoltages[element.nodes[terminal]],
    extra: (k) => solution.values[rows[k]],
  }
  return element.def.current(ctx)
}
