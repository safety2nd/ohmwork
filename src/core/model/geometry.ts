import type { Point, Rotation } from './types'

/** Rotate a point about the origin, clockwise on screen (y grows downwards). */
export function rotatePoint(p: Point, rotation: Rotation): Point {
  switch (rotation) {
    case 0:
      return { x: p.x, y: p.y }
    case 90:
      return { x: zero(-p.y), y: p.x }
    case 180:
      return { x: zero(-p.x), y: zero(-p.y) }
    case 270:
      return { x: p.y, y: zero(-p.x) }
  }
}

/** Local component coordinates to world coordinates. */
export function toWorld(local: Point, position: Point, rotation: Rotation): Point {
  const r = rotatePoint(local, rotation)
  return { x: r.x + position.x, y: r.y + position.y }
}

export function pointKey(p: Point): string {
  return `${p.x},${p.y}`
}

export function samePoint(a: Point, b: Point): boolean {
  return a.x === b.x && a.y === b.y
}

const EPS = 1e-9

/** True when p lies on segment ab, excluding the two end points. */
export function isStrictlyInsideSegment(p: Point, a: Point, b: Point): boolean {
  const abx = b.x - a.x
  const aby = b.y - a.y
  const apx = p.x - a.x
  const apy = p.y - a.y
  const lengthSq = abx * abx + aby * aby
  if (lengthSq === 0) return false
  const cross = abx * apy - aby * apx
  if (Math.abs(cross) > EPS * Math.sqrt(lengthSq)) return false
  const dot = apx * abx + apy * aby
  return dot > EPS && dot < lengthSq - EPS
}

export function distanceSq(a: Point, b: Point): number {
  const dx = a.x - b.x
  const dy = a.y - b.y
  return dx * dx + dy * dy
}

/** Avoid -0 so keys and equality stay predictable. */
function zero(v: number): number {
  return v === 0 ? 0 : v
}
