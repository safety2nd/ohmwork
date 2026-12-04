import { describe, expect, it } from 'vitest'
import { formatForInput, formatNumberLatex, formatSI, formatSILatex, parseValue, roundSig } from './units'

describe('parseValue', () => {
  it('reads the forms in the spec: 4.7k, 10m, 1M', () => {
    expect(parseValue('4.7k')).toBeCloseTo(4700, 9)
    expect(parseValue('10m')).toBeCloseTo(0.01, 15)
    expect(parseValue('1M')).toBe(1e6)
  })

  it('reads plain numbers, signs, exponents and spaces', () => {
    expect(parseValue('470')).toBe(470)
    expect(parseValue('-5')).toBe(-5)
    expect(parseValue('−5')).toBe(-5)
    expect(parseValue('+12')).toBe(12)
    expect(parseValue('.5')).toBe(0.5)
    expect(parseValue('1e3')).toBe(1000)
    expect(parseValue(' 2.2 k ')).toBeCloseTo(2200, 9)
  })

  it('reads every prefix, with m for milli and M for mega', () => {
    expect(parseValue('1p')).toBe(1e-12)
    expect(parseValue('1n')).toBe(1e-9)
    expect(parseValue('1u')).toBe(1e-6)
    expect(parseValue('1µ')).toBe(1e-6)
    expect(parseValue('1m')).toBe(1e-3)
    expect(parseValue('1k')).toBe(1e3)
    expect(parseValue('1K')).toBe(1e3)
    expect(parseValue('1M')).toBe(1e6)
    expect(parseValue('1meg')).toBe(1e6)
    expect(parseValue('1G')).toBe(1e9)
  })

  it('accepts the unit, if it is the right one', () => {
    expect(parseValue('2.2kΩ', 'Ω')).toBeCloseTo(2200, 9)
    expect(parseValue('100 ohm', 'Ω')).toBe(100)
    expect(parseValue('12V', 'V')).toBe(12)
    expect(parseValue('10mA', 'A')).toBeCloseTo(0.01, 15)
    expect(parseValue('12V', 'A')).toBeNull()
  })

  it('reads the prefix as a decimal point: 4k7, and 4R7 for resistances', () => {
    expect(parseValue('4k7')).toBeCloseTo(4700, 9)
    expect(parseValue('2M2')).toBeCloseTo(2.2e6, 3)
    expect(parseValue('4R7', 'Ω')).toBeCloseTo(4.7, 12)
    expect(parseValue('4R7', 'V')).toBeNull()
  })

  it('accepts a decimal comma', () => {
    expect(parseValue('1,5k')).toBeCloseTo(1500, 9)
  })

  it('rejects text that is not a number', () => {
    for (const text of ['', 'abc', 'k', '1.2.3', '4x', '1kk', '--1']) expect(parseValue(text)).toBeNull()
  })
})

describe('formatForInput', () => {
  it('round-trips through parseValue', () => {
    for (const value of [4700, 0.01, 1e6, 20, 1.5e-6, -5, 470, 0.0047, 4.7123e3, 1e-3]) {
      expect(parseValue(formatForInput(value))).toBeCloseTo(value, 12)
    }
    expect(formatForInput(4700)).toBe('4.7k')
    expect(formatForInput(0.01)).toBe('10m')
    expect(formatForInput(20)).toBe('20')
    expect(formatForInput(1e6)).toBe('1M')
  })
})

describe('formatSI', () => {
  it('matches the examples in the spec', () => {
    expect(formatSI(0.4706, 'A')).toBe('471 mA')
    expect(formatSI(4.6154, 'Ω')).toBe('4.62 Ω')
    expect(formatSI(2200, 'Ω')).toBe('2.2 kΩ')
  })

  it('rounds to 3 significant figures and drops trailing zeros', () => {
    expect(formatSI(19.6154, 'Ω')).toBe('19.6 Ω')
    expect(formatSI(1.0196, 'A')).toBe('1.02 A')
    expect(formatSI(5.098, 'V')).toBe('5.1 V')
    expect(formatSI(20, 'V')).toBe('20 V')
    expect(formatSI(100, 'Ω')).toBe('100 Ω')
  })

  it('moves to the next prefix when rounding reaches 1000', () => {
    expect(formatSI(0.9996, 'A')).toBe('1 A')
    expect(formatSI(999.6, 'Ω')).toBe('1 kΩ')
    expect(formatSI(999_600, 'Ω')).toBe('1 MΩ')
  })

  it('covers the prefixes from pico to giga', () => {
    expect(formatSI(1.5e-12, 'A')).toBe('1.5 pA')
    expect(formatSI(4.7e-9, 'A')).toBe('4.7 nA')
    expect(formatSI(1.5e-6, 'A')).toBe('1.5 µA')
    expect(formatSI(10e-3, 'A')).toBe('10 mA')
    expect(formatSI(4.7e6, 'Ω')).toBe('4.7 MΩ')
    expect(formatSI(1e9, 'Ω')).toBe('1 GΩ')
  })

  it('uses a true minus sign and shows tiny values as zero', () => {
    expect(formatSI(-0.2727, 'A')).toBe('−273 mA')
    expect(formatSI(0, 'V')).toBe('0 V')
    expect(formatSI(3e-17, 'A')).toBe('0 A')
  })
})

describe('formatSILatex', () => {
  it('writes the prefix and unit upright', () => {
    expect(formatSILatex(0.4706, 'A')).toBe('471\\,\\mathrm{mA}')
    expect(formatSILatex(2200, 'Ω')).toBe('2.2\\,\\mathrm{k\\Omega}')
    expect(formatSILatex(1.5e-6, 'A')).toBe('1.5\\,\\mathrm{\\mu A}')
    expect(formatSILatex(-6, 'V')).toBe('-6\\,\\mathrm{V}')
  })
})

describe('formatNumberLatex', () => {
  it('keeps everyday numbers plain', () => {
    expect(formatNumberLatex(0.015333)).toBe('0.0153')
    expect(formatNumberLatex(-0.002)).toBe('-0.002')
    expect(formatNumberLatex(2200)).toBe('2200')
    expect(formatNumberLatex(0)).toBe('0')
  })

  it('switches to powers of ten for very large or small numbers', () => {
    expect(formatNumberLatex(4.7e6)).toBe('4.7 \\times 10^{6}')
    expect(formatNumberLatex(2.13e-5)).toBe('2.13 \\times 10^{-5}')
  })
})

describe('roundSig', () => {
  it('rounds to significant figures', () => {
    expect(roundSig(4.61538)).toBe(4.62)
    expect(roundSig(0.000123456, 2)).toBe(0.00012)
    expect(roundSig(0)).toBe(0)
  })
})
