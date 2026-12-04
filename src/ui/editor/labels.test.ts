import { describe, expect, it } from 'vitest'
import { analyzeCircuit, defaultRegistry, examples } from '../../core'
import { layoutLabels, overlaps, segmentCrossesBox } from './labels'
import { componentBounds } from './ops'

describe('layoutLabels', () => {
  it.each(examples.map((e) => [e.key, e.circuit] as const))(
    'keeps the %s labels clear of each other and of the parts',
    (_, circuit) => {
      const analysis = analyzeCircuit(circuit)
      const results = analysis.status === 'solved' ? analysis.solution.components : null
      for (const fontSize of [0.5, 0.6]) {
        const layouts = [...layoutLabels(circuit, defaultRegistry, results, { fontSize }).values()]
        const boxes = layouts.flatMap((l) => l.boxes.map((box) => ({ id: l.componentId, box })))
        for (const a of boxes) {
          for (const b of boxes) if (a !== b && a.id !== b.id) expect(overlaps(a.box, b.box)).toBe(false)
          for (const c of circuit.components) {
            const def = defaultRegistry.get(c.type)
            if (def && c.id !== a.id) expect(overlaps(a.box, componentBounds(c, def))).toBe(false)
          }
        }
      }
    },
  )

  it('labels every part except ground symbols, with results once solved', () => {
    const circuit = examples[1].circuit
    const analysis = analyzeCircuit(circuit)
    if (analysis.status !== 'solved') throw new Error('unsolved')
    const layouts = layoutLabels(circuit, defaultRegistry, analysis.solution.components, { fontSize: 0.5 })
    expect([...layouts.keys()].sort()).toEqual(['R1', 'R2', 'R3', 'R4', 'R5', 'V1'])
    expect(layouts.get('R5')?.rows.map((r) => r.text)).toEqual(['R5 500 Ω', '588 mV', '1.18 mA'])
    expect(layouts.get('V1')?.rows.map((r) => r.text)).toEqual(['V1 10 V', '41.8 mA'])
  })
})

describe('crowded labels', () => {
  it('drop the voltage rather than overlap when there is no clear spot', () => {
    const circuit = examples[1].circuit // the bridge, at the text size a 375 px phone ends up with
    const analysis = analyzeCircuit(circuit)
    if (analysis.status !== 'solved') throw new Error('unsolved')
    for (const fontSize of [0.65, 0.7]) {
      const layouts = [...layoutLabels(circuit, defaultRegistry, analysis.solution.components, { fontSize }).values()]
      const boxes = layouts.flatMap((l) => l.boxes.map((box) => ({ id: l.componentId, box })))
      for (const a of boxes) for (const b of boxes) if (a.id !== b.id) expect(overlaps(a.box, b.box)).toBe(false)
      // Every label keeps its name and its current.
      for (const l of layouts) {
        expect(l.rows.some((r) => r.kind === 'name')).toBe(true)
        expect(l.rows.some((r) => r.kind === 'current')).toBe(true)
      }
    }
  })
})

describe('segmentCrossesBox', () => {
  const box = { minX: 0, minY: 0, maxX: 2, maxY: 1 }
  it('detects segments through, into and past the box', () => {
    expect(segmentCrossesBox({ x: -1, y: 0.5 }, { x: 3, y: 0.5 }, box)).toBe(true)
    expect(segmentCrossesBox({ x: 1, y: 0.5 }, { x: 1, y: 5 }, box)).toBe(true)
    expect(segmentCrossesBox({ x: -1, y: 2 }, { x: 3, y: 2 }, box)).toBe(false)
    expect(segmentCrossesBox({ x: 3, y: -1 }, { x: 3, y: 4 }, box)).toBe(false)
  })
})
