import type { NetElement } from '../netlist/types'
import { formatNumberLatex, formatSILatex } from '../units'

/** Keep ids safe inside \mathrm{…}: letters and digits only. */
export function texSafe(text: string): string {
  const safe = text.replace(/[^A-Za-z0-9]/g, '')
  return safe.length > 0 ? safe : '?'
}

/**
 * The symbol for an element's own value: R1 → R_{1}, V2 → V_{2}, I1 → I_{1}.
 * Ids that don't follow the prefix-number pattern keep their full id as the subscript.
 */
export function valueSymbol(element: NetElement): string {
  const symbol = element.def.params[0]?.symbol ?? element.def.prefix
  const id = element.componentId
  const rest = id.startsWith(element.def.prefix) ? id.slice(element.def.prefix.length) : ''
  if (/^\d+$/.test(rest)) return `${symbol}_{${rest}}`
  return `${symbol}_{\\mathrm{${texSafe(id)}}}`
}

/** Voltage across or current through a component: V_{\mathrm{R1}}, I_{\mathrm{R1}}. */
export function elementQuantity(quantity: 'V' | 'I', componentId: string): string {
  return `${quantity}_{\\mathrm{${texSafe(componentId)}}}`
}

/** Voltage of a node: V_{\mathrm{B}}. */
export function nodeVoltage(name: string): string {
  return `V_{\\mathrm{${texSafe(name)}}}`
}

/** A symbol with an upright subscript: R_{\mathrm{eq}}. */
export function labelled(symbol: string, label: string): string {
  return `${symbol}_{\\mathrm{${texSafe(label)}}}`
}

export function frac(numerator: string, denominator: string): string {
  return `\\frac{${numerator}}{${denominator}}`
}

/** "(A → B)" after a current, giving the direction it flows. */
export function direction(from: string, to: string): string {
  return `\\;(\\mathrm{${texSafe(from)}} \\to \\mathrm{${texSafe(to)}})`
}

export const ohms = (value: number): string => formatSILatex(value, 'Ω')
export const volts = (value: number): string => formatSILatex(value, 'V')
export const amps = (value: number): string => formatSILatex(value, 'A')
export const num = formatNumberLatex

/** Wrap a negative quantity in brackets so "a − (−5 V)" reads correctly. */
export function bracketIfNegative(tex: string, value: number): string {
  return tex.trimStart().startsWith('-') || value < 0 ? `\\left(${tex}\\right)` : tex
}

export interface Term {
  readonly sign: 1 | -1
  readonly tex: string
}

/** Join signed terms: [+a, −b, +c] → "a - b + c". An empty sum is 0. */
export function joinTerms(terms: readonly Term[]): string {
  if (terms.length === 0) return '0'
  return terms
    .map((t, i) => {
      if (i === 0) return t.sign < 0 ? `-${t.tex}` : t.tex
      return t.sign < 0 ? ` - ${t.tex}` : ` + ${t.tex}`
    })
    .join('')
}

/** A signed numeric term, with the sign pulled out so sums read "x - 5" rather than "x + -5". */
export function numberTerm(value: number): Term {
  return { sign: value < 0 ? -1 : 1, tex: num(Math.abs(value)) }
}
