import { describe, expect, it } from 'vitest'
import type { CircuitErrorCode } from '../core/errors'
import { examples } from '../core/examples'
import { en, listNames } from './en'

const codes: CircuitErrorCode[] = [
  'unknownComponent',
  'invalidValue',
  'noSource',
  'voltageSourceShorted',
  'disconnected',
  'openCircuit',
  'voltageSourcesConflict',
  'voltageSourcesParallel',
  'currentSourcesSeries',
  'singular',
]

describe('strings', () => {
  it('has a message for every error code', () => {
    expect(Object.keys(en.errors).sort()).toEqual([...codes].sort())
  })

  it.each(codes)('%s reads well with one, two and three names', (code) => {
    for (const names of [['R1'], ['V1', 'V2'], ['V1', 'V2', 'V3']]) {
      const message = en.errors[code](names)
      expect(message.length).toBeGreaterThan(20)
      expect(message).not.toMatch(/undefined|\s\s|\s[.,]/)
    }
  })

  it('names the parts a message is about', () => {
    expect(en.errors.voltageSourcesConflict(['V1', 'V2'])).toContain('V1 and V2')
    expect(en.errors.openCircuit(['R3'])).toContain('R3 is not')
    expect(en.errors.disconnected(['R3', 'R4'])).toContain('R3 and R4 are not')
  })

  it('step titles read cleanly', () => {
    const s = en.steps
    const titles = [
      s.parallel(['R3', 'R4', 'R5']),
      s.series(['R1', 'Rp']),
      s.totalCurrent('V1'),
      s.sourceVoltage('I1'),
      s.voltageDivider('R1'),
      s.currentDivider('R3'),
      s.referenceGround('D'),
      s.referenceVoltageSource('D', 'V1'),
      s.referenceCurrentSource('D', 'I1'),
      s.referenceFirstNode('A'),
      s.knownNode('A', 'V1'),
      s.kcl('B'),
      s.kclSupernode(['A', 'B'], ['V2']),
      s.kclSupernode(['A', 'B', 'C'], ['V2', 'V3']),
      s.supernodeConstraint('V2'),
      s.system,
      s.solveOne('A'),
      s.solveMany,
      s.branchCurrent('R1'),
      s.shorted('R2', 'A'),
      s.sourceInSeries('V1', 'R1'),
      s.sourceKcl('V1', 'A'),
      s.currentSourceVoltage('I1'),
    ]
    for (const title of titles) expect(title).not.toMatch(/undefined|\s\s|\s[.,:]/)
    expect(s.kclSupernode(['A', 'B'], ['V2'])).toContain('V2 joins nodes A and B')
    expect(s.kclSupernode(['A', 'B', 'C'], ['V2', 'V3'])).toContain('V2 and V3 join nodes A, B and C')
  })

  it('has a title for every example', () => {
    for (const e of examples) expect(en.examples[e.key]).toBeTruthy()
  })

  it('lists names in plain English', () => {
    expect(listNames([])).toBe('')
    expect(listNames(['R1'])).toBe('R1')
    expect(listNames(['R1', 'R2'])).toBe('R1 and R2')
    expect(listNames(['R1', 'R2', 'R3'])).toBe('R1, R2 and R3')
  })
})
