import { describe, expect, it } from 'vitest'
import { formatNumberLatex, formatSI, formatSILatex, roundSig } from './units'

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
