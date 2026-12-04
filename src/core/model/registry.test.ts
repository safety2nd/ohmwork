import { describe, expect, it } from 'vitest'
import { analyzeCircuit } from '../solver/analyze'
import { circuitFromConnections } from '../testing/connections'
import { builtInComponents, defaultRegistry, resistor } from './components'
import { stampAdmittance, voltageAcross } from './components/stamps'
import { createRegistry, resolveParams, type ComponentDef } from './registry'

describe('built-in components', () => {
  it.each(builtInComponents.map((d) => [d.type, d] as const))('%s is well formed', (_, def) => {
    expect(def.terminals.length).toBe(def.kind === 'ground' ? 1 : 2)
    for (const t of def.terminals) {
      expect(Number.isInteger(t.position.x) && Number.isInteger(t.position.y)).toBe(true)
      const { x, y, width, height } = def.symbol.bounds
      expect(t.position.x).toBeGreaterThanOrEqual(x)
      expect(t.position.x).toBeLessThanOrEqual(x + width)
      expect(t.position.y).toBeGreaterThanOrEqual(y)
      expect(t.position.y).toBeLessThanOrEqual(y + height)
    }
    for (const p of def.params) {
      expect(p.defaultValue).toBeGreaterThanOrEqual(p.min)
      expect(p.defaultValue).toBeLessThanOrEqual(p.max)
    }
    if (def.animation.kind === 'flow') {
      // Dots run from terminal 0 to terminal 1 for a positive current.
      expect(def.animation.path[0]).toEqual(def.terminals[0].position)
      expect(def.animation.path[def.animation.path.length - 1]).toEqual(def.terminals[1].position)
    }
    expect(def.symbol.strokes.length + def.symbol.fills.length).toBeGreaterThan(0)
  })

  it('have unique types and designator prefixes', () => {
    expect(new Set(builtInComponents.map((d) => d.type)).size).toBe(builtInComponents.length)
    expect(new Set(builtInComponents.map((d) => d.prefix)).size).toBe(builtInComponents.length)
  })
})

describe('registry', () => {
  it('rejects duplicate types', () => {
    expect(() => createRegistry([resistor, resistor])).toThrow(/Duplicate/)
  })

  it('fills in default parameters', () => {
    expect(resolveParams(resistor, {})).toEqual({ resistance: 1000 })
    expect(resolveParams(resistor, { resistance: 47 })).toEqual({ resistance: 47 })
  })

  it('can solve with a new component type without changes to the solver', () => {
    // A conductance element: a resistor specified in siemens. Only this definition is new.
    const conductance: ComponentDef = {
      ...resistor,
      type: 'conductance',
      prefix: 'G',
      params: [{ key: 'conductance', symbol: 'G', unit: 'S', defaultValue: 0.001, min: 1e-9, max: 1e3 }],
      stamp(ctx) {
        stampAdmittance(ctx, ctx.scalar.fromReal(ctx.params.conductance))
      },
      current(ctx) {
        return ctx.scalar.mul(voltageAcross(ctx), ctx.scalar.fromReal(ctx.params.conductance))
      },
      resistance: (params) => 1 / params.conductance,
    }
    const registry = createRegistry([...builtInComponents, conductance])
    const circuit = circuitFromConnections(
      [
        ['V1', 'voltageSource', { voltage: 10 }, 'a', 'gnd'],
        ['G1', 'conductance', { conductance: 0.5 }, 'a', 'gnd'],
      ],
      registry,
    )
    const analysis = analyzeCircuit(circuit, registry)
    expect(analysis.status).toBe('solved')
    if (analysis.status !== 'solved') return
    expect(analysis.solution.components.G1.current).toBeCloseTo(5, 12)
    expect(analysis.solution.equivalentResistance).toBeCloseTo(2, 12)
  })

  it('the default registry knows every built-in type', () => {
    for (const def of builtInComponents) expect(defaultRegistry.get(def.type)).toBe(def)
    expect(defaultRegistry.get('capacitor')).toBeUndefined()
  })
})
