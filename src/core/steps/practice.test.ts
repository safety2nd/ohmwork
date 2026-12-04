import { describe, expect, it } from 'vitest'
import { strings } from '../../i18n'
import { seriesParallel, twoSources, wheatstone } from '../examples'
import type { Circuit } from '../model/types'
import { analyzeCircuit } from '../solver/analyze'
import { circuitFromConnections, seededRandom, type Connection } from '../testing/connections'
import { parseValue } from '../units'
import { checkAnswer, close, generateSteps, planNodal, type Exercise, type Step } from '.'

const s = strings.steps
const m = s.exercise

function stepsOf(circuit: Circuit): readonly Step[] {
  const analysis = analyzeCircuit(circuit)
  if (analysis.status !== 'solved') throw new Error('unsolved')
  return generateSteps(analysis.netlist, analysis.solution)?.steps ?? []
}

function exerciseOf(steps: readonly Step[], title: string, index = 0): Exercise {
  const step = steps.find((x) => x.title === title)
  const exercise = step?.exercises?.[index]
  if (!exercise) throw new Error(`No exercise for "${title}"`)
  return exercise
}

/** Mark a typed answer the way the panel does. */
function mark(exercise: Exercise, typed: string) {
  const value = parseValue(typed, exercise.unit)
  if (value === null) throw new Error(`Not a number: ${typed}`)
  return checkAnswer(exercise, value, s)
}

const said = (message: string) => ({ kind: 'mistake', message })

describe('series-parallel exercises (test circuit 1)', () => {
  const steps = stepsOf(seriesParallel)

  it('accepts the answer, rounded to 3 significant figures, with or without the unit', () => {
    const rp = exerciseOf(steps, 'R3, R4 and R5 are in parallel')
    expect(mark(rp, '4.62')).toEqual({ kind: 'correct' })
    expect(mark(rp, '4.615')).toEqual({ kind: 'correct' })
    expect(mark(rp, '4.62 Ω')).toEqual({ kind: 'correct' })
    expect(mark(rp, '4.7')).toEqual({ kind: 'wrong' })
  })

  it('recognises adding parallel resistors as if in series, and stopping at 1/Rp', () => {
    const rp = exerciseOf(steps, 'R3, R4 and R5 are in parallel')
    expect(mark(rp, '45')).toEqual(said(m.parallelAsSeries(['R3', 'R4', 'R5'])))
    expect(mark(rp, '0.2167')).toEqual(said(m.reciprocal))
    expect(mark(rp, '4620')).toEqual(said(m.prefix))
  })

  it('recognises combining series resistors as if in parallel', () => {
    const req = exerciseOf(steps, 'R1, Rp and R2 are in series')
    expect(mark(req, '19.6')).toEqual({ kind: 'correct' })
    expect(mark(req, '1.94')).toEqual(said(m.seriesAsParallel(['R1', 'Rp', 'R2'])))
  })

  it("recognises Ohm's law turned round", () => {
    const itot = exerciseOf(steps, "Total current from V1 (Ohm's law)")
    expect(mark(itot, '1.02')).toEqual({ kind: 'correct' })
    expect(mark(itot, '1020m')).toEqual({ kind: 'correct' })
    expect(mark(itot, '392')).toEqual(said(m.ohmMultiplied))
    expect(mark(itot, '0.981')).toEqual(said(m.ohmUpsideDown))
  })

  it('recognises divider mistakes', () => {
    const vr1 = exerciseOf(steps, 'Voltage across R1 (voltage divider)')
    expect(mark(vr1, '5.1')).toEqual({ kind: 'correct' })
    expect(mark(vr1, '78.4')).toEqual(said(m.voltageDividerFlipped))
    expect(mark(vr1, '20')).toEqual(said(m.wholeVoltage('R1')))

    const ir3 = exerciseOf(steps, 'Current through R3 (current divider)')
    expect(mark(ir3, '471m')).toEqual({ kind: 'correct' })
    expect(mark(ir3, '2.21')).toEqual(said(m.currentDividerFlipped))
    expect(mark(ir3, '1.02')).toEqual(said(m.wholeCurrent('R3')))
    expect(mark(ir3, '0.34')).toEqual(said(m.equalSplit))
    expect(mark(ir3, '-0.471')).toEqual(said(m.sign))
  })
})

describe('nodal exercises', () => {
  it('KCL at B in the bridge: the coefficient of V_B and the right-hand side', () => {
    const steps = stepsOf(wheatstone)
    const coefficient = exerciseOf(steps, s.kcl('B'), 0)
    expect(coefficient.unit).toBe('S')
    expect(mark(coefficient, '0.0153')).toEqual({ kind: 'correct' })
    expect(mark(coefficient, '15.3mS')).toEqual({ kind: 'correct' })
    expect(mark(coefficient, '0.01333')).toEqual(said(m.leftOut('R5', 'B')))
    expect(mark(coefficient, '900')).toEqual(said(m.resistancesNotConductances))

    const constant = exerciseOf(steps, s.kcl('B'), 1)
    expect(mark(constant, '0.1')).toEqual({ kind: 'correct' })
    expect(mark(constant, '-0.1')).toEqual(said(m.constantSign))
  })

  it("branch currents: using one node voltage, or adding them", () => {
    const steps = stepsOf(wheatstone)
    const ir1 = exerciseOf(steps, s.branchCurrent('R1'))
    expect(mark(ir1, '25.9m')).toEqual({ kind: 'correct' })
    // The direction is given in the question, so only the size counts.
    expect(mark(ir1, '-25.9m')).toEqual({ kind: 'correct' })
    expect(mark(ir1, '0.1')).toEqual(said(m.singleNodeVoltage('R1')))
    expect(mark(ir1, '174m')).toEqual(said(m.addedVoltages))
  })

  it("a source's current from KCL: leaving a current out", () => {
    const steps = stepsOf(wheatstone)
    const iv1 = exerciseOf(steps, s.sourceKcl('V1', 'A'))
    expect(mark(iv1, '41.8m')).toEqual({ kind: 'correct' })
    expect(mark(iv1, '15.9m')).toEqual(said(m.leftOutCurrent('R1')))
    expect(mark(iv1, '25.9m')).toEqual(said(m.leftOutCurrent('R2')))
  })

  it('a node fixed by a source, and solving for one node', () => {
    const steps = stepsOf(twoSources)
    const vb = exerciseOf(steps, s.knownNode('B', 'V1'))
    expect(mark(vb, '12')).toEqual({ kind: 'correct' })
    expect(mark(vb, '-12')).toEqual(said(m.sourcePolarity))
    const va = exerciseOf(steps, s.solveOne('A'))
    expect(mark(va, '6.55')).toEqual({ kind: 'correct' })
    expect(mark(va, '0.153')).toEqual(said(m.solveUpsideDown))
  })

  it('leaves setting-up steps without exercises', () => {
    const steps = stepsOf(wheatstone)
    expect(steps.find((x) => x.title === s.referenceGround('D'))?.exercises).toBeUndefined()
    expect(steps.find((x) => x.title === s.system)?.exercises).toBeUndefined()
  })
})

describe('every exercise is answerable and its answer agrees with the solver', () => {
  it('holds on the examples and 150 random circuits', () => {
    const random = seededRandom(424242)
    const pick = <T>(items: readonly T[]): T => items[Math.floor(random() * items.length)]
    const circuits: Circuit[] = [seriesParallel, wheatstone, twoSources]
    for (let trial = 0; trial < 150; trial++) {
      const nodes = Array.from({ length: 2 + Math.floor(random() * 4) }, (_, i) => `n${i}`)
      const connections: Connection[] = nodes.map((n, i) => [`R${i + 1}`, 'resistor', { resistance: 1 + Math.round(random() * 999) }, n, nodes[(i + 1) % nodes.length]] as const)
      for (let k = Math.floor(random() * 3); k > 0; k--) {
        connections.push([`R${connections.length + 1}`, 'resistor', { resistance: 1 + Math.round(random() * 999) }, pick(nodes), pick(nodes)])
      }
      for (let k = 1 + Math.floor(random() * 2); k > 0; k--) {
        const a = pick(nodes)
        const b = pick(nodes.filter((n) => n !== a))
        connections.push(
          random() < 0.6
            ? [`V${connections.length + 1}`, 'voltageSource', { voltage: 1 + Math.round(random() * 20) }, a, b]
            : [`I${connections.length + 1}`, 'currentSource', { current: 0.001 * (1 + Math.round(random() * 50)) }, a, b],
        )
      }
      circuits.push(circuitFromConnections(connections))
    }

    let exercises = 0
    for (const circuit of circuits) {
      const analysis = analyzeCircuit(circuit)
      if (analysis.status !== 'solved') continue
      const steps = generateSteps(analysis.netlist, analysis.solution)?.steps ?? []
      const rows = planNodal(analysis.netlist).rows
      for (const step of steps) {
        for (const exercise of step.exercises ?? []) {
          exercises++
          expect(Number.isFinite(exercise.answer)).toBe(true)
          // The right answer is marked right.
          expect(checkAnswer(exercise, exercise.answer, s)).toEqual({ kind: 'correct' })
          // No predicted mistake can be confused with the right answer.
          for (const mistake of exercise.mistakes) {
            const confusable = exercise.magnitude
              ? close(Math.abs(mistake.value), Math.abs(exercise.answer))
              : close(mistake.value, exercise.answer)
            expect(confusable).toBe(false)
          }
          // The answer is one of the step's own results, or (for KCL) a number in the equations.
          const fromResults = step.results.some((r) => close(Math.abs(r.value), Math.abs(exercise.answer)))
          const fromRows = rows.some((row) => close(row.rhs, exercise.answer) || [...row.coefficients.values()].some((c) => close(c, exercise.answer)))
          expect(fromResults || fromRows).toBe(true)
        }
      }
    }
    expect(exercises).toBeGreaterThan(300)
  }, 30_000)
})
