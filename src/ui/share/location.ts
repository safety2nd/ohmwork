import { decodeCircuit, encodeCircuit, examples, type Circuit } from '../../core'

/** The circuit in the page's link, if any. */
export function readLinkText(): string {
  if (typeof location === 'undefined') return ''
  const raw = location.hash.slice(1)
  try {
    return decodeURIComponent(raw)
  } catch {
    return raw
  }
}

/**
 * What the page opens with: the circuit in the link, or test circuit 1. `linkProblem` is true
 * when there was a link but it couldn't be read.
 */
export function startupCircuit(): { circuit: Circuit; linkProblem: boolean } {
  const text = readLinkText()
  if (!text) return { circuit: examples[0].circuit, linkProblem: false }
  const circuit = decodeCircuit(text)
  return circuit ? { circuit, linkProblem: false } : { circuit: examples[0].circuit, linkProblem: true }
}

/** A link that opens this circuit. */
export function shareUrl(circuit: Circuit): string {
  return `${location.origin}${location.pathname}#${encodeCircuit(circuit)}`
}
