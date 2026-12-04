import type { ResultContext, StampContext } from '../registry'

/** Stamp an admittance y between terminals 0 and 1. */
export function stampAdmittance<T>(ctx: StampContext<T>, y: T): void {
  const a = ctx.node(0)
  const b = ctx.node(1)
  const minusY = ctx.scalar.neg(y)
  ctx.add(a, a, y)
  ctx.add(b, b, y)
  ctx.add(a, b, minusY)
  ctx.add(b, a, minusY)
}

/** v(terminal 0) − v(terminal 1). */
export function voltageAcross<T>(ctx: ResultContext<T>): T {
  return ctx.scalar.sub(ctx.voltage(0), ctx.voltage(1))
}

/** Circle of radius r centred on the origin, as SVG path data. */
export function circlePath(r: number): string {
  return `M ${-r} 0 A ${r} ${r} 0 1 1 ${r} 0 A ${r} ${r} 0 1 1 ${-r} 0 Z`
}
