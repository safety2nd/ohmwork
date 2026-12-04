import { decodeCircuit, encodeCircuit, examples, type Circuit } from '../../core'

/** Added after the circuit in a link to open it as an exercise, with the working hidden. */
const PRACTICE_FLAG = 'practice'

/** The circuit text in the page's link, and whether it asks for practice mode. */
export function readLink(): { text: string; practice: boolean } {
  if (typeof location === 'undefined') return { text: '', practice: false }
  let raw = location.hash.slice(1)
  try {
    raw = decodeURIComponent(raw)
  } catch {
    // keep it as it is
  }
  const [text = '', ...flags] = raw.split('&')
  return { text, practice: flags.includes(PRACTICE_FLAG) }
}

/**
 * What the page opens with: the circuit in the link, or test circuit 1. `linkProblem` is true
 * when there was a link but it couldn't be read.
 */
export function startupCircuit(): { circuit: Circuit; linkProblem: boolean; practice: boolean } {
  const { text, practice } = readLink()
  if (!text) return { circuit: examples[0].circuit, linkProblem: false, practice }
  const circuit = decodeCircuit(text)
  return circuit
    ? { circuit, linkProblem: false, practice }
    : { circuit: examples[0].circuit, linkProblem: true, practice: false }
}

/** The part of a link after '#': the circuit, plus the practice flag for an exercise. */
export function linkHash(circuit: Circuit, practice: boolean): string {
  return `${encodeCircuit(circuit)}${practice ? `&${PRACTICE_FLAG}` : ''}`
}

/** A link that opens this circuit, as an exercise if `practice` is set. */
export function shareUrl(circuit: Circuit, practice = false): string {
  return `${location.origin}${location.pathname}#${linkHash(circuit, practice)}`
}
