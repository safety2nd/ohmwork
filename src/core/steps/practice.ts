import type { StepStrings } from '../../i18n'
import type { Exercise } from './types'

export type Verdict =
  | { readonly kind: 'correct' }
  | { readonly kind: 'mistake'; readonly message: string }
  | { readonly kind: 'wrong' }

/**
 * Answers within 1% count: students round to 3 significant figures along the way, and the
 * steps display 3 significant figures too.
 */
const TOLERANCE = 0.01

export function close(value: number, target: number): boolean {
  return Math.abs(value - target) <= TOLERANCE * Math.abs(target) + 1e-12 * (1 + Math.abs(target))
}

/**
 * Mark an answer. A recognised wrong answer gets a message saying what probably went wrong;
 * the exercise's own predicted mistakes come first, then slips that can happen anywhere
 * (sign, prefix, reciprocal).
 */
export function checkAnswer(exercise: Exercise, value: number, s: StepStrings): Verdict {
  const { answer } = exercise
  const given = exercise.magnitude ? Math.abs(value) : value
  const target = exercise.magnitude ? Math.abs(answer) : answer
  if (close(given, target)) return { kind: 'correct' }

  for (const m of exercise.mistakes) {
    const wrong = exercise.magnitude ? Math.abs(m.value) : m.value
    if (close(given, wrong)) return { kind: 'mistake', message: m.message }
  }
  if (!exercise.magnitude && target !== 0 && close(-given, target)) {
    return { kind: 'mistake', message: s.exercise.sign }
  }
  for (const factor of [1e3, 1e6, 1e-3, 1e-6]) {
    if (target !== 0 && close(given, target * factor)) return { kind: 'mistake', message: s.exercise.prefix }
  }
  if ((exercise.unit === 'Ω' || exercise.unit === 'S') && target !== 0 && given !== 0 && close(1 / given, target)) {
    return { kind: 'mistake', message: s.exercise.reciprocal }
  }
  return { kind: 'wrong' }
}

/**
 * Keep only mistakes that can be told apart from the right answer (with equal resistors, for
 * example, a flipped ratio gives the right number) and from each other. When only the size is
 * asked for (`magnitude`), a mistake of the same size can't be told apart either.
 */
export function distinctMistakes(
  answer: number,
  candidates: readonly { value: number; message: string }[],
  magnitude = false,
) {
  const same = (a: number, b: number) => (magnitude ? close(Math.abs(a), Math.abs(b)) : close(a, b))
  const kept: { value: number; message: string }[] = []
  for (const c of candidates) {
    if (!Number.isFinite(c.value) || same(c.value, answer)) continue
    if (kept.some((k) => same(k.value, c.value))) continue
    kept.push(c)
  }
  return kept
}
