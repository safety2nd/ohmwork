import { part, wire } from '../model/build'
import type { Circuit } from '../model/types'

export type ExampleKey = 'seriesParallel' | 'wheatstone' | 'twoSources'

export interface Example {
  readonly key: ExampleKey
  readonly circuit: Circuit
}

/**
 * 1. Series-parallel: 20 V source, R1 = 5 Ω in series, R3 ∥ R4 ∥ R5 (10, 15, 20 Ω), R2 = 10 Ω in series.
 * No ground symbol, so the reference is the negative terminal of V1.
 *
 *    +--R1--+----+----+
 *    |      |    |    |
 *    V1     R3   R4   R5
 *    |      |    |    |
 *    +--R2--+----+----+
 */
export const seriesParallel: Circuit = {
  components: [
    part('V1', 'voltageSource', 0, 2, 0, { voltage: 20 }),
    part('R1', 'resistor', 4, 0, 0, { resistance: 5 }),
    part('R2', 'resistor', 4, 4, 0, { resistance: 10 }),
    part('R3', 'resistor', 9, 2, 90, { resistance: 10 }),
    part('R4', 'resistor', 14, 2, 90, { resistance: 15 }),
    part('R5', 'resistor', 19, 2, 90, { resistance: 20 }),
  ],
  wires: [
    wire('W1', [0, 0], [2, 0]),
    wire('W2', [6, 0], [19, 0]),
    wire('W3', [0, 4], [2, 4]),
    wire('W4', [6, 4], [19, 4]),
  ],
}

/**
 * 2. Wheatstone bridge: 10 V from A (+) to D (ground); R1 A–B, R2 A–C, R3 B–D, R4 C–D, R5 B–C.
 *
 *    A-----+---------+
 *    |     R1        R2
 *    V1    B---R5----C
 *    |     R3        R4
 *    D-----+---------+
 *    ⏚
 */
export const wheatstone: Circuit = {
  components: [
    part('V1', 'voltageSource', 0, 6, 0, { voltage: 10 }),
    part('R1', 'resistor', 4, 2, 90, { resistance: 100 }),
    part('R2', 'resistor', 16, 2, 90, { resistance: 200 }),
    part('R3', 'resistor', 4, 10, 90, { resistance: 300 }),
    part('R4', 'resistor', 16, 10, 90, { resistance: 400 }),
    part('R5', 'resistor', 10, 6, 0, { resistance: 500 }),
    part('GND1', 'ground', 0, 12, 0),
  ],
  wires: [
    wire('W1', [0, 4], [0, 0], [16, 0]),
    wire('W2', [0, 8], [0, 12], [16, 12]),
    wire('W3', [4, 4], [4, 8]),
    wire('W4', [16, 4], [16, 8]),
    wire('W5', [4, 6], [8, 6]),
    wire('W6', [12, 6], [16, 6]),
  ],
}

/**
 * 3. Two sources: V1 = 12 V through R1 = 4 Ω to A, V2 = 6 V through R2 = 2 Ω to A,
 * R3 = 6 Ω from A to ground. R2 is turned round so its current is measured from V2 towards A.
 *
 *    +--R1--A--R2--+
 *    |      |      |
 *    V1     R3     V2
 *    |      |      |
 *    +------+------+
 *           ⏚
 */
export const twoSources: Circuit = {
  components: [
    part('V1', 'voltageSource', 0, 2, 0, { voltage: 12 }),
    part('R1', 'resistor', 4, 0, 0, { resistance: 4 }),
    part('R2', 'resistor', 12, 0, 180, { resistance: 2 }),
    part('R3', 'resistor', 8, 2, 90, { resistance: 6 }),
    part('V2', 'voltageSource', 16, 2, 0, { voltage: 6 }),
    part('GND1', 'ground', 8, 4, 0),
  ],
  wires: [
    wire('W1', [0, 0], [2, 0]),
    wire('W2', [6, 0], [10, 0]),
    wire('W3', [14, 0], [16, 0]),
    wire('W4', [0, 4], [16, 4]),
  ],
}

/** Built-in examples, in menu order. The app opens with the first one. */
export const examples: readonly Example[] = [
  { key: 'seriesParallel', circuit: seriesParallel },
  { key: 'wheatstone', circuit: wheatstone },
  { key: 'twoSources', circuit: twoSources },
]
