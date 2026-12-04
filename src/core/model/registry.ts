import type { Scalar } from '../solver/scalar'
import type { Params, Point } from './types'

/**
 * How the netlist checks and the step generators treat a component.
 * - passive: a two-terminal part with no source of its own (resistor; later capacitor, inductor)
 * - voltageSource / currentSource: independent sources
 * - ground: marks the reference node, carries no current
 */
export type ComponentKind = 'passive' | 'voltageSource' | 'currentSource' | 'ground'

export interface ParamDef {
  readonly key: string
  /** Quantity symbol used in formulas: R, V, I. */
  readonly symbol: string
  /** SI unit symbol: Ω, V, A. */
  readonly unit: string
  readonly defaultValue: number
  /** Inclusive range. Values outside it are rejected before solving. */
  readonly min: number
  readonly max: number
}

export interface TerminalDef {
  readonly name: string
  /** Position relative to the component origin, before rotation, in whole grid units. */
  readonly position: Point
}

/** Schematic symbol as plain SVG path data in local grid units, so the core stays DOM-free. */
export interface SymbolDef {
  readonly strokes: readonly string[]
  readonly fills: readonly string[]
  /** Local bounding box, for hit testing, selection and label placement. */
  readonly bounds: { readonly x: number; readonly y: number; readonly width: number; readonly height: number }
}

/**
 * How current is drawn through the part.
 * - flow: dots travel along `path` (local coordinates) from terminal 0 to terminal 1 when the current is positive
 * - none: no current flows through the part (ground)
 */
export type AnimationDef = { readonly kind: 'flow'; readonly path: readonly Point[] } | { readonly kind: 'none' }

/** What a component sees while it adds itself to the MNA system. */
export interface StampContext<T> {
  readonly scalar: Scalar<T>
  readonly params: Params
  /** Row and column of the node at a terminal, or -1 for the reference node. */
  node(terminal: number): number
  /** Row and column of this component's k-th extra unknown (e.g. a voltage source current). */
  extra(k: number): number
  /** Add to the system matrix. Ignored when the row or column is -1. */
  add(row: number, col: number, value: T): void
  /** Add to the right-hand side. Ignored when the row is -1. */
  addRhs(row: number, value: T): void
}

/** What a component sees when its current is read back from the solved system. */
export interface ResultContext<T> {
  readonly scalar: Scalar<T>
  readonly params: Params
  /** Node voltage at a terminal. */
  voltage(terminal: number): T
  /** Value of this component's k-th extra unknown. */
  extra(k: number): T
}

/**
 * Everything the app knows about a component type. Adding a component means writing one
 * of these and listing it in components/index.ts; the solver and editor read only this.
 *
 * Sign conventions for two-terminal parts:
 * - voltage is v(terminal 0) − v(terminal 1)
 * - current is the current entering terminal 0, passing through the part and leaving terminal 1
 * - power is voltage × current, so it is positive when the part absorbs power
 */
export interface ComponentDef {
  readonly type: string
  readonly kind: ComponentKind
  /** Designator prefix: R → R1, R2, … */
  readonly prefix: string
  readonly terminals: readonly TerminalDef[]
  readonly params: readonly ParamDef[]
  readonly symbol: SymbolDef
  readonly animation: AnimationDef
  /** Extra MNA unknowns this part needs, such as the current through a voltage source. */
  readonly extraUnknowns: number
  stamp<T>(ctx: StampContext<T>): void
  current<T>(ctx: ResultContext<T>): T
  /** Resistance in ohms, for parts that behave as a plain resistor (used by series/parallel reduction). */
  resistance?(params: Params): number
  /** Source value: volts for a voltage source, amperes for a current source. */
  sourceValue?(params: Params): number
}

export interface Registry {
  readonly all: readonly ComponentDef[]
  get(type: string): ComponentDef | undefined
}

export function createRegistry(defs: readonly ComponentDef[]): Registry {
  const byType = new Map<string, ComponentDef>()
  const prefixes = new Set<string>()
  for (const def of defs) {
    if (byType.has(def.type)) throw new Error(`Duplicate component type: ${def.type}`)
    if (prefixes.has(def.prefix)) throw new Error(`Duplicate designator prefix: ${def.prefix}`)
    byType.set(def.type, def)
    prefixes.add(def.prefix)
  }
  return { all: defs, get: (type) => byType.get(type) }
}

/** Parameter values with registry defaults filled in. */
export function resolveParams(def: ComponentDef, params: Params): Params {
  const resolved: Record<string, number> = {}
  for (const p of def.params) resolved[p.key] = params[p.key] ?? p.defaultValue
  return resolved
}
