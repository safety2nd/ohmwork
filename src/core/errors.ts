/**
 * Problems that stop a circuit from being solved. Each code has a plain-language
 * message in src/i18n; componentIds are highlighted on the canvas.
 */
export type CircuitErrorCode =
  /** A component type the registry doesn't know (e.g. from an old or edited share link). */
  | 'unknownComponent'
  /** A parameter is not a number or is outside its allowed range. */
  | 'invalidValue'
  /** No voltage or current source. */
  | 'noSource'
  /** A wire joins the two terminals of a voltage source. */
  | 'voltageSourceShorted'
  /** A group of components isn't connected to the rest of the circuit. */
  | 'disconnected'
  /** Components that aren't part of any closed loop, so no current can flow through them. */
  | 'openCircuit'
  /** Voltage sources in parallel (or in a loop) whose voltages disagree. */
  | 'voltageSourcesConflict'
  /** Voltage sources in parallel (or in a loop) that agree: the current split is undetermined. */
  | 'voltageSourcesParallel'
  /** Current sources in series with nothing else to carry current where they meet. */
  | 'currentSourcesSeries'
  /** The equations have no unique solution for a reason the checks above didn't catch. */
  | 'singular'

export interface CircuitError {
  readonly code: CircuitErrorCode
  readonly componentIds: readonly string[]
}

export function circuitError(code: CircuitErrorCode, componentIds: readonly string[] = []): CircuitError {
  return { code, componentIds }
}
