/**
 * A quantity a step works out, described precisely enough to read the same quantity back
 * from the MNA solution. Directions use node indices from the netlist.
 */
export type Quantity =
  /** Voltage of a node relative to the reference. */
  | { readonly kind: 'nodeVoltage'; readonly node: number }
  /** V(from) − V(to). */
  | { readonly kind: 'voltage'; readonly from: number; readonly to: number }
  /**
   * Current that enters a group of components at node `from` (and leaves at `to`): the sum of
   * the currents flowing from `from` into the group's components that touch it.
   */
  | { readonly kind: 'current'; readonly componentIds: readonly string[]; readonly from: number; readonly to: number }
  /** Resistance of a two-terminal group of resistors: V(from, to) / current(from → to). */
  | { readonly kind: 'resistance'; readonly componentIds: readonly string[]; readonly from: number; readonly to: number }
  /** Resistance seen by the circuit's only source. */
  | { readonly kind: 'equivalentResistance' }

export interface StepResult {
  readonly quantity: Quantity
  /** Unrounded value, in SI base units. */
  readonly value: number
}

/** A wrong answer a student is likely to give, and what it says about their working. */
export interface ExerciseMistake {
  readonly value: number
  readonly message: string
}

/**
 * Something the student works out themselves in practice mode: the step's main value, with
 * the wrong answers students typically reach and a hint.
 */
export interface Exercise {
  /** What is asked for, e.g. "R_{\mathrm{p}} = \,?". */
  readonly promptLatex: string
  readonly unit: 'Ω' | 'V' | 'A' | 'S'
  /** Unrounded correct answer, SI base units. */
  readonly answer: number
  /** True when the question gives the direction, so only the size is compared. */
  readonly magnitude: boolean
  readonly mistakes: readonly ExerciseMistake[]
  readonly hint: string
}

export interface Step {
  readonly title: string
  /** The formula in symbols, e.g. I = V / R. Empty when the step has none. */
  readonly formulaLatex: string
  /** The formula with numbers put in. Empty when the step has none. */
  readonly substitutedLatex: string
  /** The answer, rounded for display. Empty when the step has none. */
  readonly resultLatex: string
  /** Components (and wires) the step is about, highlighted when the step is tapped. */
  readonly highlightIds: readonly string[]
  /**
   * The unrounded numbers this step works out. Every one must match the solver within 1e-9;
   * the tests check that, and the reduction generator checks it before it is used.
   */
  readonly results: readonly StepResult[]
  /** What the student is asked to work out in practice mode (none for steps that only set up). */
  readonly exercises?: readonly Exercise[]
}

export type StepMethod = 'reduction' | 'nodal'

export interface StepsResult {
  readonly method: StepMethod
  readonly steps: readonly Step[]
}
