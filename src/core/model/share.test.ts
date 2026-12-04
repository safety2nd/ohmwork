import { describe, expect, it } from 'vitest'
import { examples } from '../examples'
import { analyzeCircuit } from '../solver/analyze'
import { decodeCircuit, encodeCircuit } from './share'
import type { Circuit } from './types'

describe('share links', () => {
  it.each(examples.map((e) => [e.key, e.circuit] as const))('round-trips the %s example exactly', (_, circuit) => {
    const text = encodeCircuit(circuit)
    expect(decodeCircuit(text)).toEqual({
      ...circuit,
      // Ground symbols have no parameters; everything else comes back as written.
      components: circuit.components.map((c) => ({ ...c, params: { ...c.params } })),
    })
  })

  it('is short and readable', () => {
    const text = encodeCircuit(examples[0].circuit)
    expect(text).toBe(
      'v1~V1,V,0,2,0,20;R1,R,4,0,0,5;R2,R,4,4,0,10;R3,R,9,2,1,10;R4,R,14,2,1,15;R5,R,19,2,1,20' +
        '~W1,0,0,2,0;W2,6,0,19,0;W3,0,4,2,4;W4,6,4,19,4',
    )
  })

  it('uses only characters that survive in a URL fragment', () => {
    for (const e of examples) expect(encodeCircuit(e.circuit)).toMatch(/^[A-Za-z0-9,;~.\-+_]*$/)
  })

  it('round-trips awkward values', () => {
    const circuit: Circuit = {
      components: [
        { id: 'R1', type: 'resistor', params: { resistance: 4.7e-3 }, position: { x: -3, y: 7 }, rotation: 270 },
        { id: 'I1', type: 'currentSource', params: { current: -1e-7 }, position: { x: 0, y: 0 }, rotation: 180 },
        { id: 'V1', type: 'voltageSource', params: { voltage: 0.1 + 0.2 }, position: { x: 5, y: 5 }, rotation: 90 },
      ],
      wires: [{ id: 'W1', points: [{ x: -3, y: 7 }, { x: -3, y: 9 }, { x: 10, y: 9 }] }],
    }
    expect(decodeCircuit(encodeCircuit(circuit))).toEqual(circuit)
  })

  it('handles an empty circuit', () => {
    expect(encodeCircuit({ components: [], wires: [] })).toBe('v1~~')
    expect(decodeCircuit('v1~~')).toEqual({ components: [], wires: [] })
  })

  it('fills in missing values with defaults', () => {
    expect(decodeCircuit('v1~R1,R,0,0,0~')?.components[0].params).toEqual({ resistance: 1000 })
  })

  it('rejects malformed links', () => {
    for (const bad of [
      '',
      'v2~~',
      'v1~',
      'v1~~~',
      'v1~R1,R,0,0,4~', // rotation out of range
      'v1~R1,R,0.5,0,0~', // not on the grid
      'v1~R1,R,0,0,0,abc~', // value not a number
      'v1~R1,R,0,0,0;R1,R,4,0,0~', // duplicate id
      'v1~1R,R,0,0,0~', // bad id
      'v1~~W1,0,0', // wire with one point
      'v1~~W1,0,0,1', // odd coordinate count
      'v1~R1,R,999999,0,0~', // absurdly far away
    ]) {
      expect(decodeCircuit(bad), bad).toBeNull()
    }
  })

  it('keeps parts of an unknown type and reports them', () => {
    const circuit = decodeCircuit('v1~V1,V,0,2,0,5;C1,C,4,2,1,0.001~')
    expect(circuit?.components[1].type).toBe('?C')
    expect(encodeCircuit(circuit ?? { components: [], wires: [] })).toBe('v1~V1,V,0,2,0,5;C1,C,4,2,1~')
    const analysis = analyzeCircuit(circuit ?? { components: [], wires: [] })
    expect(analysis.status === 'error' && analysis.error.code).toBe('unknownComponent')
  })
})
