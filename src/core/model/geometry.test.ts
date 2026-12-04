import { describe, expect, it } from 'vitest'
import { isStrictlyInsideSegment, pointKey, rotatePoint, toWorld } from './geometry'

describe('rotatePoint', () => {
  it('rotates clockwise on screen (y down)', () => {
    const p = { x: 2, y: 0 }
    expect(rotatePoint(p, 0)).toEqual({ x: 2, y: 0 })
    expect(rotatePoint(p, 90)).toEqual({ x: 0, y: 2 })
    expect(rotatePoint(p, 180)).toEqual({ x: -2, y: 0 })
    expect(rotatePoint(p, 270)).toEqual({ x: 0, y: -2 })
  })

  it('never produces -0, so point keys stay stable', () => {
    expect(pointKey(rotatePoint({ x: 0, y: 0 }, 180))).toBe('0,0')
    expect(pointKey(rotatePoint({ x: 0, y: 3 }, 90))).toBe('-3,0')
    expect(pointKey(rotatePoint({ x: 3, y: 0 }, 270))).toBe('0,-3')
  })
})

describe('toWorld', () => {
  it('rotates then translates', () => {
    expect(toWorld({ x: -2, y: 0 }, { x: 9, y: 2 }, 90)).toEqual({ x: 9, y: 0 })
    expect(toWorld({ x: 2, y: 0 }, { x: 9, y: 2 }, 90)).toEqual({ x: 9, y: 4 })
  })
})

describe('isStrictlyInsideSegment', () => {
  const a = { x: 0, y: 0 }
  const b = { x: 10, y: 0 }

  it('accepts interior points', () => {
    expect(isStrictlyInsideSegment({ x: 4, y: 0 }, a, b)).toBe(true)
  })

  it('rejects the end points', () => {
    expect(isStrictlyInsideSegment(a, a, b)).toBe(false)
    expect(isStrictlyInsideSegment(b, a, b)).toBe(false)
  })

  it('rejects points off the line or beyond the ends', () => {
    expect(isStrictlyInsideSegment({ x: 4, y: 1 }, a, b)).toBe(false)
    expect(isStrictlyInsideSegment({ x: 11, y: 0 }, a, b)).toBe(false)
    expect(isStrictlyInsideSegment({ x: -1, y: 0 }, a, b)).toBe(false)
  })

  it('works for diagonal segments and ignores zero-length ones', () => {
    expect(isStrictlyInsideSegment({ x: 2, y: 2 }, { x: 0, y: 0 }, { x: 4, y: 4 })).toBe(true)
    expect(isStrictlyInsideSegment({ x: 2, y: 3 }, { x: 0, y: 0 }, { x: 4, y: 4 })).toBe(false)
    expect(isStrictlyInsideSegment({ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 })).toBe(false)
  })
})
