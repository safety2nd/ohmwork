import { describe, expect, it } from 'vitest'
import { analyzeCircuit, defaultRegistry, examples } from '../../core'
import { fitCircuit } from './fit'
import { labelFontSize, layoutLabels } from './labels'
import { layoutNodeTags } from './nodeTags'
import { worldToScreen } from './viewport'

const sizes = {
  phone: { width: 412, height: 450 },
  desktop: { width: 880, height: 690 },
}

describe('fitCircuit', () => {
  for (const [device, size] of Object.entries(sizes)) {
    it.each(examples.map((e) => [e.key, e.circuit] as const))(`shows all of %s, labels included, on a ${device}`, (_, circuit) => {
      const view = fitCircuit(circuit, defaultRegistry, size)
      if (!view) throw new Error('no view')
      const analysis = analyzeCircuit(circuit)
      if (analysis.status !== 'solved') throw new Error('unsolved')
      const fontSize = labelFontSize(view.zoom)
      const tags = layoutNodeTags(analysis.netlist, circuit, defaultRegistry, fontSize * 0.8)
      const labels = layoutLabels(circuit, defaultRegistry, analysis.solution.components, {
        fontSize,
        obstacles: tags.map((t) => t.box),
      })
      const boxes = [...tags.map((t) => t.box), ...[...labels.values()].flatMap((l) => l.boxes)]
      for (const box of boxes) {
        const topLeft = worldToScreen({ x: box.minX, y: box.minY }, view)
        const bottomRight = worldToScreen({ x: box.maxX, y: box.maxY }, view)
        expect(topLeft.x).toBeGreaterThanOrEqual(0)
        expect(topLeft.y).toBeGreaterThanOrEqual(0)
        expect(bottomRight.x).toBeLessThanOrEqual(size.width)
        expect(bottomRight.y).toBeLessThanOrEqual(size.height)
      }
    })
  }

  it('returns null for an empty circuit', () => {
    expect(fitCircuit({ components: [], wires: [] }, defaultRegistry, sizes.phone)).toBeNull()
  })
})
