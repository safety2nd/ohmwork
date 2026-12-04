import { describe, expect, it } from 'vitest'
import { analyzeCircuit, examples, generateSteps, type Step } from '../../core'
import { START } from '../store'
import { afterAnswer, afterShow, practicePosition, stepsDone } from './practice'

function stepsOf(index: number): readonly Step[] {
  const analysis = analyzeCircuit(examples[index].circuit)
  if (analysis.status !== 'solved') throw new Error('unsolved')
  return generateSteps(analysis.netlist, analysis.solution)?.steps ?? []
}

describe('practice progress', () => {
  it('starts at the first exercise, passing over steps with nothing to work out', () => {
    const bridge = stepsOf(1) // nodal: step 1 chooses the reference, nothing to answer
    expect(bridge[0].exercises).toBeUndefined()
    expect(practicePosition(bridge, START)).toEqual({ done: false, step: 1, exercise: 0 })
  })

  it('walks through every exercise of a step before moving on', () => {
    const bridge = stepsOf(1)
    const kcl = bridge.findIndex((s) => (s.exercises?.length ?? 0) === 2)
    let progress = afterAnswer(bridge, kcl, 0, { step: kcl, exercise: 0, shown: [] })
    expect(practicePosition(bridge, progress)).toEqual({ done: false, step: kcl, exercise: 1 })
    progress = afterAnswer(bridge, kcl, 1, progress)
    expect(practicePosition(bridge, progress)).toMatchObject({ done: false, step: kcl + 1 })
  })

  it('finishes after the last exercise, counting shown steps as done', () => {
    const steps = stepsOf(0)
    let progress = START
    for (;;) {
      const position = practicePosition(steps, progress)
      if (position.done) break
      progress = position.step === 0 ? afterShow(0, progress) : afterAnswer(steps, position.step, position.exercise, progress)
    }
    const position = practicePosition(steps, progress)
    expect(position).toEqual({ done: true })
    expect(stepsDone(steps, position)).toBe(steps.length)
    expect(progress.shown).toEqual([0])
  })
})
