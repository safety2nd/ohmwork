import type { ComponentDef } from '../registry'
import { stampAdmittance, voltageAcross } from './stamps'

/** Horizontal by default: terminal 0 on the left, terminal 1 on the right. */
export const resistor: ComponentDef = {
  type: 'resistor',
  kind: 'passive',
  prefix: 'R',
  terminals: [
    { name: 'a', position: { x: -2, y: 0 } },
    { name: 'b', position: { x: 2, y: 0 } },
  ],
  params: [{ key: 'resistance', symbol: 'R', unit: 'Ω', defaultValue: 1000, min: 1e-3, max: 1e9 }],
  symbol: {
    strokes: [
      'M -2 0 L -1 0 L -0.833 -0.35 L -0.5 0.35 L -0.167 -0.35 L 0.167 0.35 L 0.5 -0.35 L 0.833 0.35 L 1 0 L 2 0',
    ],
    fills: [],
    bounds: { x: -2, y: -0.5, width: 4, height: 1 },
  },
  animation: {
    kind: 'flow',
    path: [
      { x: -2, y: 0 },
      { x: 2, y: 0 },
    ],
  },
  extraUnknowns: 0,
  stamp(ctx) {
    stampAdmittance(ctx, ctx.scalar.fromReal(1 / ctx.params.resistance))
  },
  current(ctx) {
    return ctx.scalar.div(voltageAcross(ctx), ctx.scalar.fromReal(ctx.params.resistance))
  },
  resistance: (params) => params.resistance,
}
