import { strings, type StepStrings } from '../../i18n'
import type { Netlist } from '../netlist/types'
import type { Solution } from '../solver/analyze'
import { nodalSteps } from './nodal'
import { reductionSteps } from './reduction'
import type { StepsResult } from './types'

/**
 * Explain a solved circuit. Series–parallel reduction when the circuit has one source and
 * reduces that way; nodal analysis otherwise. The solver has already produced the numbers;
 * these steps show how a student would get them. Null only for parts the generators can't explain.
 */
export function generateSteps(
  netlist: Netlist,
  solution: Solution,
  stepStrings: StepStrings = strings.steps,
): StepsResult | null {
  const reduction = reductionSteps(netlist, solution, stepStrings)
  if (reduction) return { method: 'reduction', steps: reduction }
  const nodal = nodalSteps(netlist, solution, stepStrings)
  if (nodal) return { method: 'nodal', steps: nodal }
  return null
}

export { checkSteps, quantityFromSolution, type Mismatch } from './verify'
export { planNodal, type NodalRow } from './nodal'
export { checkAnswer, close, type Verdict } from './practice'
export type { Exercise, ExerciseMistake, Quantity, Step, StepMethod, StepResult, StepsResult } from './types'
