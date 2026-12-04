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

const PREFIX_VALUES: Readonly<Record<string, number>> = {
  p: 1e-12,
  n: 1e-9,
  u: 1e-6,
  µ: 1e-6, // micro sign
  μ: 1e-6, // Greek mu
  m: 1e-3,
  k: 1e3,
  K: 1e3,
  M: 1e6,
  G: 1e9,
}

/** Unit spellings that may trail a typed value, by SI unit symbol. */
const UNIT_SPELLINGS: Readonly<Record<string, RegExp>> = {
  Ω: /(?:ohms?|Ω|Ω)$/i,
  V: /v$/i,
  A: /a$/i,
  S: /S$/,
}

/**
 * Read a value the way students type it: "4.7k", "10m", "1M", "2.2 kΩ", "470", "-5", "1e3",
 * "4k7" (= 4.7k), "1meg", "1,5" (decimal comma), and for resistances "4R7" (= 4.7 Ω).
 * m is milli and M is mega. Returns null if the text isn't a number.
 */
export function parseValue(text: string, unit = ''): number | null {
  let s = text.trim().replace(/\s+/g, '').replace(/[−–]/g, '-')
  const spelling = UNIT_SPELLINGS[unit]
  if (spelling) s = s.replace(spelling, '')
  s = s.replace(/meg$/i, 'M')
  if (!s.includes('.')) s = s.replace(',', '.')
  if (s === '') return null

  // The prefix standing in for the decimal point: 4k7, 2M2, and for resistances 4R7.
  const embedded = /^([+-]?\d+)([pnuµμmkKMG]|R)(\d+)$/.exec(s)
  if (embedded && (embedded[2] !== 'R' || unit === 'Ω')) {
    const multiplier = embedded[2] === 'R' ? 1 : PREFIX_VALUES[embedded[2]]
    return Number(`${embedded[1]}.${embedded[3]}`) * multiplier
  }

  const plain = /^([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)([pnuµμmkKMG]?)$/.exec(s)
  if (!plain) return null
  const value = Number(plain[1]) * (plain[2] ? PREFIX_VALUES[plain[2]] : 1)
  return Number.isFinite(value) ? value : null
}

/**
 * A value as it should appear in an edit box: an SI prefix and up to 6 significant figures,
 * no unit, so it parses back to the same number. 4700 → "4.7k", 0.01 → "10m".
 */
export function formatForInput(value: number): string {
  if (value === 0 || !Number.isFinite(value)) return String(value)
  const rounded = roundSig(value, 6)
  let exponent = Math.floor(Math.log10(Math.abs(rounded)) / 3) * 3
  exponent = Math.min(9, Math.max(-12, exponent))
  let mantissa = roundSig(rounded / 10 ** exponent, 6)
  if (Math.abs(mantissa) >= 1000 && exponent < 9) {
    exponent += 3
    mantissa = roundSig(rounded / 10 ** exponent, 6)
  }
  return `${mantissa}${PREFIXES[exponent]}`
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
