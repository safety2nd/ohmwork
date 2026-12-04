import { describe, expect, it } from 'vitest'
import type { CircuitErrorCode } from '../errors'
import { seriesParallel, twoSources, wheatstone } from '../examples'
import { part, wire } from '../model/build'
import type { Circuit } from '../model/types'
import { buildNetlist } from '../netlist/extract'
import { circuitFromConnections } from '../testing/connections'
import { analyzeCircuit, solveNetlist } from './analyze'

function expectError(circuit: Circuit, code: CircuitErrorCode, componentIds: string[]): void {
  const analysis = analyzeCircuit(circuit)
  expect(analysis.status).toBe('error')
  if (analysis.status !== 'error') return
  expect(analysis.error.code).toBe(code)
  expect([...analysis.error.componentIds].sort()).toEqual([...componentIds].sort())
}

describe('error cases', () => {
  it('an empty canvas is not an error, just empty', () => {
    expect(analyzeCircuit({ components: [], wires: [] }).status).toBe('empty')
  })

  it('no source', () => {
    const circuit = circuitFromConnections([
      ['R1', 'resistor', { resistance: 10 }, 'a', 'b'],
      ['R2', 'resistor', { resistance: 10 }, 'a', 'b'],
    ])
    expectError(circuit, 'noSource', [])
  })

  it('open circuit: a wire missing from a series loop', () => {
    // Example 1 without the wire from V1− to R2.
    const circuit = { ...seriesParallel, wires: seriesParallel.wires.filter((w) => w.id !== 'W3') }
    expectError(circuit, 'openCircuit', ['V1', 'R1', 'R2'])
  })

  it('open circuit: a resistor with one end hanging', () => {
    const circuit = circuitFromConnections([
      ['V1', 'voltageSource', { voltage: 5 }, 'a', 'gnd'],
      ['R1', 'resistor', { resistance: 100 }, 'a', 'gnd'],
      ['R2', 'resistor', { resistance: 100 }, 'a', 'loose'],
    ])
    expectError(circuit, 'openCircuit', ['R2'])
  })

  it('voltage source shorted by a wire', () => {
    // A wire straight down across V2 in example 3, from its + to its − terminal.
    const circuit = { ...twoSources, wires: [...twoSources.wires, wire('W9', [16, 0], [16, 4])] }
    expectError(circuit, 'voltageSourceShorted', ['V2'])
  })

  it('two voltage sources of different values in parallel', () => {
    const circuit = circuitFromConnections([
      ['V1', 'voltageSource', { voltage: 12 }, 'a', 'gnd'],
      ['V2', 'voltageSource', { voltage: 6 }, 'a', 'gnd'],
      ['R1', 'resistor', { resistance: 100 }, 'a', 'gnd'],
    ])
    expectError(circuit, 'voltageSourcesConflict', ['V1', 'V2'])
  })

  it('two equal voltage sources in parallel', () => {
    const circuit = circuitFromConnections([
      ['V1', 'voltageSource', { voltage: 9 }, 'a', 'gnd'],
      ['V2', 'voltageSource', { voltage: 9 }, 'a', 'gnd'],
      ['R1', 'resistor', { resistance: 100 }, 'a', 'gnd'],
    ])
    expectError(circuit, 'voltageSourcesParallel', ['V1', 'V2'])
  })

  it('a loop of three voltage sources whose voltages do not add up', () => {
    const circuit = circuitFromConnections([
      ['V1', 'voltageSource', { voltage: 5 }, 'a', 'b'],
      ['V2', 'voltageSource', { voltage: 3 }, 'b', 'c'],
      ['V3', 'voltageSource', { voltage: 1 }, 'a', 'c'], // would need 8 V
      ['R1', 'resistor', { resistance: 100 }, 'a', 'c'],
    ])
    expectError(circuit, 'voltageSourcesConflict', ['V1', 'V2', 'V3'])
  })

  it('a group of components not connected to the rest', () => {
    // A stray resistor next to the Wheatstone bridge.
    const circuit = { ...wheatstone, components: [...wheatstone.components, part('R9', 'resistor', 30, 4)] }
    expectError(circuit, 'disconnected', ['R9'])
  })

  it('a second, separate circuit', () => {
    const circuit = circuitFromConnections([
      ['V1', 'voltageSource', { voltage: 5 }, 'a', 'b'],
      ['R1', 'resistor', { resistance: 100 }, 'a', 'b'],
      ['R2', 'resistor', { resistance: 100 }, 'a', 'b'],
      ['R3', 'resistor', { resistance: 100 }, 'c', 'd'],
      ['R4', 'resistor', { resistance: 100 }, 'c', 'd'],
    ])
    expectError(circuit, 'disconnected', ['R3', 'R4'])
  })

  it('a ground symbol not connected to anything', () => {
    const circuit = { ...seriesParallel, components: [...seriesParallel.components, part('GND1', 'ground', 30, 10)] }
    expectError(circuit, 'disconnected', ['GND1'])
  })

  it('current sources in series', () => {
    const circuit = circuitFromConnections([
      ['I1', 'currentSource', { current: 0.001 }, 'gnd', 'mid'],
      ['I2', 'currentSource', { current: 0.002 }, 'mid', 'top'],
      ['R1', 'resistor', { resistance: 100 }, 'top', 'gnd'],
    ])
    expectError(circuit, 'currentSourcesSeries', ['I1', 'I2'])
  })

  it('values out of range', () => {
    const withResistance = (resistance: number) =>
      circuitFromConnections([
        ['V1', 'voltageSource', { voltage: 5 }, 'a', 'b'],
        ['R1', 'resistor', { resistance }, 'a', 'b'],
      ])
    expectError(withResistance(0), 'invalidValue', ['R1'])
    expectError(withResistance(-10), 'invalidValue', ['R1'])
    expectError(withResistance(Number.NaN), 'invalidValue', ['R1'])
    expectError(withResistance(Number.POSITIVE_INFINITY), 'invalidValue', ['R1'])
    expect(analyzeCircuit(withResistance(1e-3)).status).toBe('solved')
    expect(analyzeCircuit(withResistance(1e9)).status).toBe('solved')
  })

  it('a component type this version does not know', () => {
    const circuit = { ...seriesParallel, components: [...seriesParallel.components, part('C1', 'capacitor', 30, 0)] }
    expectError(circuit, 'unknownComponent', ['C1'])
  })

  it('maps a singular system to an error instead of returning garbage', () => {
    // Bypass the topology checks: two equal sources in parallel are singular for MNA.
    const circuit = circuitFromConnections([
      ['V1', 'voltageSource', { voltage: 9 }, 'a', 'gnd'],
      ['V2', 'voltageSource', { voltage: 9 }, 'a', 'gnd'],
    ])
    expect(solveNetlist(buildNetlist(circuit))).toBeNull()
  })

  it('a current source shorted by a wire is allowed: its current just flows through the wire', () => {
    const circuit = circuitFromConnections([
      ['V1', 'voltageSource', { voltage: 5 }, 'a', 'gnd'],
      ['R1', 'resistor', { resistance: 100 }, 'a', 'gnd'],
      ['I1', 'currentSource', { current: 0.5 }, 'gnd', 'gnd'],
    ])
    const analysis = analyzeCircuit(circuit)
    expect(analysis.status).toBe('solved')
  })
})
