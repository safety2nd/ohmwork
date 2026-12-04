import { describe, expect, it } from 'vitest'
import { buildNetlist, defaultRegistry, examples } from '../../core'
import { hitTest } from './hitTest'
import { junctionPoints, openTerminals } from './junctions'

const [seriesParallel, wheatstone] = examples.map((e) => e.circuit)
const hit = (x: number, y: number, radius = 0.5) => hitTest(seriesParallel, defaultRegistry, { x, y }, radius)

describe('hitTest', () => {
  it('finds terminals first, so a drag there draws a wire', () => {
    expect(hit(2.2, 0.1)).toEqual({ kind: 'terminal', componentId: 'R1', terminal: 0, point: { x: 2, y: 0 } })
  })

  it('finds a component body', () => {
    expect(hit(4, 0.2)).toEqual({ kind: 'component', componentId: 'R1' })
    // R3 is vertical at x = 9.
    expect(hit(9.2, 2)).toEqual({ kind: 'component', componentId: 'R3' })
  })

  it('finds a wire, with the nearest point on it', () => {
    expect(hit(11.5, 4.2)).toEqual({ kind: 'wire', wireId: 'W4', point: { x: 11.5, y: 4 } })
  })

  it('finds nothing on empty canvas', () => {
    expect(hit(12, 2)).toBeNull()
  })
})

describe('junctions', () => {
  it('puts dots where three or more connections meet', () => {
    const dots = junctionPoints(buildNetlist(seriesParallel), seriesParallel, defaultRegistry)
    const keys = dots.map((p) => `${p.x},${p.y}`).sort()
    // R3 and R4 stand on the rails mid-wire; R5 sits at the rails' ends (only two connections there).
    expect(keys).toEqual(['14,0', '14,4', '9,0', '9,4'])
  })

  it('finds terminals with nothing attached', () => {
    const lone = { ...wheatstone, components: [...wheatstone.components, { id: 'R9', type: 'resistor', params: {}, position: { x: 30, y: 0 }, rotation: 0 as const }] }
    const open = openTerminals(buildNetlist(lone), lone, defaultRegistry)
    expect(open).toEqual([
      { x: 28, y: 0 },
      { x: 32, y: 0 },
    ])
  })
})
