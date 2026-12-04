import { describe, expect, it } from 'vitest'
import { solveLinear } from './linear'
import { realScalar, type Scalar } from './scalar'

describe('solveLinear (real)', () => {
  it('solves a 3×3 system', () => {
    const a = [
      [2, 1, -1],
      [-3, -1, 2],
      [-2, 1, 2],
    ]
    const x = solveLinear(realScalar, a, [8, -11, -3])
    expect(x).not.toBeNull()
    ;[2, 3, -1].forEach((v, i) => expect(x?.[i]).toBeCloseTo(v, 12))
  })

  it('pivots past a zero on the diagonal', () => {
    // The shape a voltage source gives: a zero where its own equation meets its current.
    const x = solveLinear(
      realScalar,
      [
        [0, 1],
        [1, 0],
      ],
      [5, 7],
    )
    expect(x).toEqual([7, 5])
  })

  it('returns null for singular matrices', () => {
    expect(
      solveLinear(
        realScalar,
        [
          [1, 2],
          [2, 4],
        ],
        [1, 2],
      ),
    ).toBeNull()
    expect(
      solveLinear(
        realScalar,
        [
          [1, 0],
          [0, 0],
        ],
        [1, 0],
      ),
    ).toBeNull()
    // A floating triangle of resistors (no reference node): singular, but rounding means the
    // last pivot comes out as a tiny non-zero number rather than exactly zero.
    const [ga, gb, gc] = [1 / 3, 1 / 7, 1 / 11]
    const laplacian = [
      [ga + gb, -ga, -gb],
      [-ga, ga + gc, -gc],
      [-gb, -gc, gb + gc],
    ]
    expect(solveLinear(realScalar, laplacian, [1, -1, 0])).toBeNull()
  })

  it('handles the empty system', () => {
    expect(solveLinear(realScalar, [], [])).toEqual([])
  })

  it('does not modify its inputs', () => {
    const a = [
      [0, 1],
      [1, 0],
    ]
    const b = [5, 7]
    solveLinear(realScalar, a, b)
    expect(a).toEqual([
      [0, 1],
      [1, 0],
    ])
    expect(b).toEqual([5, 7])
  })

  it('does not mistake conductances spanning twelve decades for a singular matrix', () => {
    // A 1 mΩ resistor and a 1 GΩ resistor in series from a 1 V source to ground: the widest
    // range the registry allows. The source current comes from a difference of two nearly equal
    // node voltages, so about five digits are lost to cancellation; that is inherent to nodal
    // analysis in double precision and still far beyond the 3 significant figures we display.
    const g1 = 1e3
    const g2 = 1e-9
    const a = [
      [g1, -g1, 1],
      [-g1, g1 + g2, 0],
      [1, 0, 0],
    ]
    const x = solveLinear(realScalar, a, [0, 0, 1])
    expect(x).not.toBeNull()
    const current = 1 / (1e-3 + 1e9)
    expect(x?.[1]).toBeCloseTo(1 - current * 1e-3, 12)
    expect(Math.abs((x?.[2] ?? 0) / -current - 1)).toBeLessThan(1e-3)
  })

  it('rejects a matrix that is not square', () => {
    expect(() => solveLinear(realScalar, [[1, 2]], [1])).toThrow()
  })
})

describe('solveLinear (complex)', () => {
  // A minimal complex field, to show the elimination works for AC analysis later.
  type Complex = { re: number; im: number }
  const c = (re: number, im = 0): Complex => ({ re, im })
  const complexScalar: Scalar<Complex> = {
    zero: c(0),
    one: c(1),
    add: (a, b) => c(a.re + b.re, a.im + b.im),
    sub: (a, b) => c(a.re - b.re, a.im - b.im),
    mul: (a, b) => c(a.re * b.re - a.im * b.im, a.re * b.im + a.im * b.re),
    div: (a, b) => {
      const d = b.re * b.re + b.im * b.im
      return c((a.re * b.re + a.im * b.im) / d, (a.im * b.re - a.re * b.im) / d)
    },
    neg: (a) => c(-a.re, -a.im),
    abs: (a) => Math.hypot(a.re, a.im),
    fromReal: (x) => c(x),
  }

  it('solves a complex system', () => {
    const a = [
      [c(1, 1), c(0, -1)],
      [c(2), c(1, 3)],
    ]
    const expected = [c(1, -2), c(0.5, 1)]
    const b = a.map((row) =>
      row.reduce((sum, v, j) => complexScalar.add(sum, complexScalar.mul(v, expected[j])), complexScalar.zero),
    )
    const x = solveLinear(complexScalar, a, b)
    expect(x).not.toBeNull()
    x?.forEach((v, i) => {
      expect(v.re).toBeCloseTo(expected[i].re, 12)
      expect(v.im).toBeCloseTo(expected[i].im, 12)
    })
  })
})
