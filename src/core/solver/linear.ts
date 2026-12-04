import type { Scalar } from './scalar'

/**
 * Pivots smaller than this (after each row is scaled so its largest entry is 1) are treated
 * as zero. Topology checks catch structurally singular circuits before we get here; this is
 * the numerical backstop.
 */
const PIVOT_TOLERANCE = 1e-13

/**
 * Solve A·x = b by Gaussian elimination with partial pivoting.
 * Returns null when the matrix is singular (or the result is not finite).
 * The inputs are not modified.
 */
export function solveLinear<T>(scalar: Scalar<T>, matrix: readonly (readonly T[])[], rhs: readonly T[]): T[] | null {
  const n = rhs.length
  if (matrix.length !== n || matrix.some((row) => row.length !== n)) {
    throw new Error(`solveLinear: expected a ${n}×${n} matrix`)
  }
  if (n === 0) return []

  // Row equilibration: scale every row so its largest entry has magnitude 1. This keeps the
  // pivot test meaningful when conductances span many orders of magnitude.
  const a = matrix.map((row) => row.slice())
  const b = rhs.slice()
  for (let i = 0; i < n; i++) {
    let largest = 0
    for (const v of a[i]) largest = Math.max(largest, scalar.abs(v))
    if (!(largest > 0) || !Number.isFinite(largest)) return null
    const factor = scalar.fromReal(1 / largest)
    for (let j = 0; j < n; j++) a[i][j] = scalar.mul(a[i][j], factor)
    b[i] = scalar.mul(b[i], factor)
  }

  for (let col = 0; col < n; col++) {
    let pivotRow = col
    let pivotSize = scalar.abs(a[col][col])
    for (let r = col + 1; r < n; r++) {
      const size = scalar.abs(a[r][col])
      if (size > pivotSize) {
        pivotSize = size
        pivotRow = r
      }
    }
    if (!(pivotSize > PIVOT_TOLERANCE)) return null
    if (pivotRow !== col) {
      ;[a[col], a[pivotRow]] = [a[pivotRow], a[col]]
      ;[b[col], b[pivotRow]] = [b[pivotRow], b[col]]
    }
    const pivot = a[col][col]
    for (let r = col + 1; r < n; r++) {
      if (scalar.abs(a[r][col]) === 0) continue
      const factor = scalar.div(a[r][col], pivot)
      a[r][col] = scalar.zero
      for (let c = col + 1; c < n; c++) a[r][c] = scalar.sub(a[r][c], scalar.mul(factor, a[col][c]))
      b[r] = scalar.sub(b[r], scalar.mul(factor, b[col]))
    }
  }

  const x = new Array<T>(n)
  for (let i = n - 1; i >= 0; i--) {
    let sum = b[i]
    for (let j = i + 1; j < n; j++) sum = scalar.sub(sum, scalar.mul(a[i][j], x[j]))
    x[i] = scalar.div(sum, a[i][i])
    if (!Number.isFinite(scalar.abs(x[i]))) return null
  }
  return x
}
