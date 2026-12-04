import type { ComponentInstance, Params, Rotation, Wire } from './types'

/** Shorthand for a component instance at grid position (x, y). */
export function part(
  id: string,
  type: string,
  x: number,
  y: number,
  rotation: Rotation = 0,
  params: Params = {},
): ComponentInstance {
  return { id, type, params, position: { x, y }, rotation }
}

/** Shorthand for a wire through the given grid points. */
export function wire(id: string, ...points: readonly (readonly [number, number])[]): Wire {
  return { id, points: points.map(([x, y]) => ({ x, y })) }
}
