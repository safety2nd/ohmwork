import type { ComponentDef } from '../registry'
import { circlePath } from './stamps'

/**
 * Ideal DC voltage source. Vertical by default with + on top.
 * Terminal 0 is +, terminal 1 is −. Its MNA unknown is the current entering + and leaving −,
 * which is negative while the source delivers power.
 */
export const voltageSource: ComponentDef = {
  type: 'voltageSource',
  kind: 'voltageSource',
  prefix: 'V',
  terminals: [
    { name: 'plus', position: { x: 0, y: -2 } },
    { name: 'minus', position: { x: 0, y: 2 } },
  ],
  params: [{ key: 'voltage', symbol: 'V', unit: 'V', defaultValue: 10, min: -1e6, max: 1e6 }],
  symbol: {
    strokes: [
      'M 0 -2 L 0 -1',
      'M 0 1 L 0 2',
      circlePath(1),
      'M -0.25 -0.45 L 0.25 -0.45 M 0 -0.7 L 0 -0.2',
      'M -0.25 0.45 L 0.25 0.45',
    ],
    fills: [],
    bounds: { x: -1, y: -2, width: 2, height: 4 },
  },
  animation: {
    kind: 'flow',
    path: [
      { x: 0, y: -2 },
      { x: 0, y: 2 },
    ],
  },
  extraUnknowns: 1,
  stamp(ctx) {
    const plus = ctx.node(0)
    const minus = ctx.node(1)
    const k = ctx.extra(0)
    const { one } = ctx.scalar
    const minusOne = ctx.scalar.neg(one)
    ctx.add(plus, k, one)
    ctx.add(minus, k, minusOne)
    ctx.add(k, plus, one)
    ctx.add(k, minus, minusOne)
    ctx.addRhs(k, ctx.scalar.fromReal(ctx.params.voltage))
  },
  current(ctx) {
    return ctx.extra(0)
  },
  sourceValue: (params) => params.voltage,
}
