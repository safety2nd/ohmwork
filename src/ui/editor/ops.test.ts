import { describe, expect, it } from 'vitest'
import { analyzeCircuit, defaultRegistry, examples, type Circuit, type ComponentDef } from '../../core'
import { addComponent, addWire, circuitBounds, moveComponent, nextId, removeComponent, rotateComponent, route, setParam, simplify } from './ops'

const [seriesParallel] = examples.map((e) => e.circuit)
const resistor = defaultRegistry.get('resistor') as ComponentDef
const pts = (...xy: [number, number][]) => xy.map(([x, y]) => ({ x, y }))

describe('nextId', () => {
  it('takes the smallest free number', () => {
    expect(nextId([], 'R')).toBe('R1')
    expect(nextId(['R1', 'R2'], 'R')).toBe('R3')
    expect(nextId(['R1', 'R3'], 'R')).toBe('R2')
    expect(nextId(['V1'], 'R')).toBe('R1')
  })
})

describe('addComponent', () => {
  it('adds a part with default values and a fresh id', () => {
    const { circuit, id } = addComponent(seriesParallel, resistor, { x: 30, y: 0 })
    expect(id).toBe('R6')
    const added = circuit.components.find((c) => c.id === 'R6')
    expect(added).toEqual({ id: 'R6', type: 'resistor', params: { resistance: 1000 }, position: { x: 30, y: 0 }, rotation: 0 })
    expect(seriesParallel.components).toHaveLength(6) // unchanged
  })
})

describe('rotateComponent, setParam, removeComponent', () => {
  it('rotates a quarter turn at a time', () => {
    let c: Circuit = seriesParallel
    for (const expected of [90, 180, 270, 0]) {
      c = rotateComponent(c, 'R1')
      expect(c.components.find((x) => x.id === 'R1')?.rotation).toBe(expected)
    }
  })

  it('sets a value, and returns the same circuit if nothing changes', () => {
    const changed = setParam(seriesParallel, 'R3', 'resistance', 22)
    expect(changed.components.find((c) => c.id === 'R3')?.params.resistance).toBe(22)
    expect(setParam(seriesParallel, 'R3', 'resistance', 10)).toBe(seriesParallel)
  })

  it('removes a component but leaves the wires', () => {
    const c = removeComponent(seriesParallel, 'R4')
    expect(c.components.map((x) => x.id)).not.toContain('R4')
    expect(c.wires).toBe(seriesParallel.wires)
  })
})

describe('route and simplify', () => {
  it('goes straight when the ends line up, otherwise makes an L', () => {
    expect(route({ x: 0, y: 0 }, { x: 5, y: 0 }, 'vertical')).toEqual(pts([0, 0], [5, 0]))
    expect(route({ x: 0, y: 0 }, { x: 5, y: 3 }, 'horizontal')).toEqual(pts([0, 0], [5, 0], [5, 3]))
    expect(route({ x: 0, y: 0 }, { x: 5, y: 3 }, 'vertical')).toEqual(pts([0, 0], [0, 3], [5, 3]))
  })

  it('drops repeats and points in the middle of a straight run, but not doubling back', () => {
    expect(simplify(pts([0, 0], [0, 0], [2, 0], [5, 0], [5, 3]))).toEqual(pts([0, 0], [5, 0], [5, 3]))
    expect(simplify(pts([0, 0], [4, 0], [2, 0]))).toEqual(pts([0, 0], [4, 0], [2, 0]))
  })
})

describe('addWire', () => {
  it('adds a simplified wire with a fresh id', () => {
    const result = addWire(seriesParallel, pts([30, 0], [32, 0], [34, 0]))
    expect(result?.id).toBe('W5')
    expect(result?.circuit.wires.at(-1)?.points).toEqual(pts([30, 0], [34, 0]))
  })

  it('refuses a wire with no length', () => {
    expect(addWire(seriesParallel, pts([3, 3], [3, 3]))).toBeNull()
  })
})

describe('moveComponent', () => {
  const r = defaultRegistry

  it('drags the ends of attached wires and keeps them at right angles', () => {
    // R1 sits on the top rail between W1 (to V1) and W2 (the rail). Lift it by 2.
    const moved = moveComponent(seriesParallel, r, 'R1', { x: 0, y: -2 })
    expect(moved.components.find((c) => c.id === 'R1')?.position).toEqual({ x: 4, y: -2 })
    expect(moved.wires.find((w) => w.id === 'W1')?.points).toEqual(pts([0, 0], [2, 0], [2, -2]))
    // W2 starts at R1's right terminal and runs along the rail; R3's terminal stays on it.
    expect(moved.wires.find((w) => w.id === 'W2')?.points).toEqual(pts([6, -2], [6, 0], [19, 0]))
  })

  it('still solves to the same answer after a move that keeps the connections', () => {
    const moved = moveComponent(seriesParallel, r, 'R1', { x: 0, y: -2 })
    const before = analyzeCircuit(seriesParallel)
    const after = analyzeCircuit(moved)
    if (before.status !== 'solved' || after.status !== 'solved') throw new Error('unsolved')
    expect(after.solution.components.R3.current).toBeCloseTo(before.solution.components.R3.current, 12)
  })

  it('moves a wire bodily when both of its ends are attached to the part', () => {
    const circuit: Circuit = {
      components: [{ id: 'R1', type: 'resistor', params: {}, position: { x: 0, y: 0 }, rotation: 0 }],
      wires: [{ id: 'W1', points: pts([-2, 0], [-2, 3], [2, 3], [2, 0]) }],
    }
    const moved = moveComponent(circuit, r, 'R1', { x: 1, y: 1 })
    expect(moved.wires[0].points).toEqual(pts([-1, 1], [-1, 4], [3, 4], [3, 1]))
  })

  it('slides the first bend of a bent wire', () => {
    const circuit: Circuit = {
      components: [{ id: 'R1', type: 'resistor', params: {}, position: { x: 0, y: 0 }, rotation: 0 }],
      wires: [{ id: 'W1', points: pts([2, 0], [5, 0], [5, 6]) }],
    }
    const moved = moveComponent(circuit, r, 'R1', { x: 0, y: 2 })
    expect(moved.wires[0].points).toEqual(pts([2, 2], [5, 2], [5, 6]))
  })

  it('does nothing for a zero move', () => {
    expect(moveComponent(seriesParallel, r, 'R1', { x: 0, y: 0 })).toBe(seriesParallel)
  })
})

describe('circuitBounds', () => {
  it('covers every part and wire', () => {
    expect(circuitBounds(seriesParallel, defaultRegistry)).toEqual({ minX: -1, minY: -0.5, maxX: 19.5, maxY: 4.5 })
    expect(circuitBounds({ components: [], wires: [] }, defaultRegistry)).toBeNull()
  })
})
