import { describe, expect, it } from 'vitest'
import { MAX_ZOOM, MIN_ZOOM, fitBounds, screenToWorld, snapToGrid, worldToScreen, zoomAround } from './viewport'

describe('viewport', () => {
  const view = { x: 100, y: 50, zoom: 20 }

  it('converts between world and screen', () => {
    expect(worldToScreen({ x: 2, y: 3 }, view)).toEqual({ x: 140, y: 110 })
    expect(screenToWorld({ x: 140, y: 110 }, view)).toEqual({ x: 2, y: 3 })
  })

  it('zooms around a screen point, keeping it fixed', () => {
    const anchor = { x: 300, y: 200 }
    const before = screenToWorld(anchor, view)
    const zoomed = zoomAround(view, anchor, 2)
    expect(zoomed.zoom).toBe(40)
    const after = screenToWorld(anchor, zoomed)
    expect(after.x).toBeCloseTo(before.x, 12)
    expect(after.y).toBeCloseTo(before.y, 12)
  })

  it('keeps the zoom within limits', () => {
    expect(zoomAround(view, { x: 0, y: 0 }, 1000).zoom).toBe(MAX_ZOOM)
    expect(zoomAround(view, { x: 0, y: 0 }, 0.001).zoom).toBe(MIN_ZOOM)
  })

  it('fits bounds into a box, centred', () => {
    const fitted = fitBounds({ minX: 0, minY: 0, maxX: 20, maxY: 4 }, { width: 440, height: 300 }, 20)
    expect(fitted.zoom).toBe(20) // (440 − 40) / 20
    const centre = screenToWorld({ x: 220, y: 150 }, fitted)
    expect(centre.x).toBeCloseTo(10, 12)
    expect(centre.y).toBeCloseTo(2, 12)
  })

  it('snaps to whole grid units', () => {
    expect(snapToGrid({ x: 2.4, y: -0.6 })).toEqual({ x: 2, y: -1 })
    expect(snapToGrid({ x: -0.4, y: 0.2 })).toEqual({ x: 0, y: 0 })
  })
})
