import type { ComponentDef } from '../registry'
import { circlePath } from './stamps'

/**
 * Ideal DC current source. Vertical by default with the arrow pointing up.
 * Terminal 0 is the tail (current enters), terminal 1 is the head (current leaves).
 */
export const currentSource: ComponentDef = {
  type: 'currentSource',
  kind: 'currentSource',
  prefix: 'I',
  terminals: [
    { name: 'in', position: { x: 0, y: 2 } },
    { name: 'out', position: { x: 0, y: -2 } },
  ],
  params: [{ key: 'current', symbol: 'I', unit: 'A', defaultValue: 0.01, min: -1e6, max: 1e6 }],
  symbol: {
    strokes: ['M 0 -2 L 0 -1', 'M 0 1 L 0 2', circlePath(1), 'M 0 0.55 L 0 -0.3'],
    fills: ['M 0 -0.65 L -0.25 -0.25 L 0.25 -0.25 Z'],
    bounds: { x: -1, y: -2, width: 2, height: 4 },
  },
  animation: {
    kind: 'flow',
    path: [
      { x: 0, y: 2 },
      { x: 0, y: -2 },
    ],
  },
  extraUnknowns: 0,
  stamp(ctx) {
    // The source pushes I out of its head into node `out` and draws I from node `in`.
    const value = ctx.scalar.fromReal(ctx.params.current)
    ctx.addRhs(ctx.node(1), value)
    ctx.addRhs(ctx.node(0), ctx.scalar.neg(value))
  },
  current(ctx) {
    return ctx.scalar.fromReal(ctx.params.current)
  },
  sourceValue: (params) => params.current,
}
