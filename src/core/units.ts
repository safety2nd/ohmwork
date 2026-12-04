/**
 * Number formatting for display: 3 significant figures with SI prefixes, trailing zeros
 * dropped (471 mA, 4.62 Ω, 2.2 kΩ). Unit symbols are SI, so they are not translated.
 */

const SIGNIFICANT_DIGITS = 3

/** Values this small are shown as 0. Below any real current or voltage in a student circuit. */
const ZERO_THRESHOLD = 1e-15

const PREFIXES: Readonly<Record<number, string>> = {
  [-12]: 'p',
  [-9]: 'n',
  [-6]: 'µ',
  [-3]: 'm',
  0: '',
  3: 'k',
  6: 'M',
  9: 'G',
}

export function roundSig(value: number, digits = SIGNIFICANT_DIGITS): number {
  if (value === 0 || !Number.isFinite(value)) return value
  return Number(value.toPrecision(digits))
}

interface SIParts {
  /** Rounded mantissa, without sign handling, e.g. "-471". */
  readonly mantissa: number
  readonly prefix: string
}

function siParts(value: number): SIParts {
  if (Math.abs(value) < ZERO_THRESHOLD) return { mantissa: 0, prefix: '' }
  const rounded = roundSig(value)
  let exponent = Math.floor(Math.log10(Math.abs(rounded)) / 3) * 3
  exponent = Math.min(9, Math.max(-12, exponent))
  let mantissa = roundSig(rounded / 10 ** exponent)
  // Guard against log10 landing just below a power of ten.
  if (Math.abs(mantissa) >= 1000 && exponent < 9) {
    exponent += 3
    mantissa = roundSig(rounded / 10 ** exponent)
  }
  return { mantissa, prefix: PREFIXES[exponent] }
}

/** "471 mA", "−273 mA", "2.2 kΩ", "0 V". Uses a true minus sign. */
export function formatSI(value: number, unit: string): string {
  if (!Number.isFinite(value)) return `${value} ${unit}`
  const { mantissa, prefix } = siParts(value)
  return `${String(mantissa).replace('-', '−')} ${prefix}${unit}`
}

/** LaTeX for a quantity with its unit: "471\,\mathrm{mA}", "4.62\,\Omega". */
export function formatSILatex(value: number, unit: string): string {
  const { mantissa, prefix } = siParts(value)
  const unitTex = `${prefix === 'µ' ? '\\mu ' : prefix}${unit === 'Ω' ? '\\Omega' : unit}`
  return `${mantissa}\\,\\mathrm{${unitTex}}`
}

/**
 * LaTeX for a bare number in an equation (base SI units, no prefix): 3 significant figures,
 * switching to powers of ten outside 0.0001 … 999 999.
 */
export function formatNumberLatex(value: number): string {
  if (Math.abs(value) < ZERO_THRESHOLD) return '0'
  const rounded = roundSig(value)
  const magnitude = Math.abs(rounded)
  if (magnitude >= 1e-4 && magnitude < 1e6) return String(rounded)
  const exponent = Math.floor(Math.log10(magnitude))
  const mantissa = roundSig(rounded / 10 ** exponent)
  return `${mantissa} \\times 10^{${exponent}}`
}
