import type { Step } from '../../core'
import type { PracticeProgress } from '../store'

export type Position = { readonly done: false; readonly step: number; readonly exercise: number } | { readonly done: true }

/**
 * The question the student is on: the first exercise at or after their progress. Steps with
 * nothing to work out (choosing the reference node, collecting the equations) are passed over;
 * they are simply shown.
 */
export function practicePosition(steps: readonly Step[], progress: PracticeProgress): Position {
  for (let i = progress.step; i < steps.length; i++) {
    const count = steps[i].exercises?.length ?? 0
    const exercise = i === progress.step ? progress.exercise : 0
    if (exercise < count) return { done: false, step: i, exercise }
  }
  return { done: true }
}

/** Progress after answering the exercise at `step`/`exercise` correctly. */
export function afterAnswer(steps: readonly Step[], step: number, exercise: number, progress: PracticeProgress): PracticeProgress {
  const count = steps[step]?.exercises?.length ?? 0
  return exercise + 1 < count
    ? { ...progress, step, exercise: exercise + 1, focus: true }
    : { ...progress, step: step + 1, exercise: 0, focus: true }
}

/** Progress after "Show me" on `step`: it is revealed and marked as shown. */
export function afterShow(step: number, progress: PracticeProgress): PracticeProgress {
  return { step: step + 1, exercise: 0, shown: [...progress.shown, step], focus: false }
}

/** How many steps are behind the student (revealed). */
export function stepsDone(steps: readonly Step[], position: Position): number {
  return position.done ? steps.length : position.step
}
