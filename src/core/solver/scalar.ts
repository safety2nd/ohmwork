/**
 * The small number interface the linear algebra is written against.
 * DC analysis uses real numbers; AC analysis can swap in complex numbers later
 * without touching the elimination code or the component stamps.
 */
export interface Scalar<T> {
  readonly zero: T
  readonly one: T
  add(a: T, b: T): T
  sub(a: T, b: T): T
  mul(a: T, b: T): T
  div(a: T, b: T): T
  neg(a: T): T
  /** Magnitude, used for pivot selection and singularity checks. */
  abs(a: T): number
  fromReal(x: number): T
}

export const realScalar: Scalar<number> = {
  zero: 0,
  one: 1,
  add: (a, b) => a + b,
  sub: (a, b) => a - b,
  mul: (a, b) => a * b,
  div: (a, b) => a / b,
  neg: (a) => -a,
  abs: (a) => Math.abs(a),
  fromReal: (x) => x,
}
