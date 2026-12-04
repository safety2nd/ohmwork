import { describe, expect, it } from 'vitest'
import { connectedComponents, findBridges } from './graph'
import { UnionFind } from './unionFind'

describe('UnionFind', () => {
  it('merges and finds sets', () => {
    const uf = new UnionFind(5)
    expect(uf.union(0, 1)).toBe(true)
    expect(uf.union(1, 0)).toBe(false)
    uf.union(3, 4)
    expect(uf.connected(0, 1)).toBe(true)
    expect(uf.connected(1, 3)).toBe(false)
    uf.union(1, 4)
    expect(uf.connected(0, 3)).toBe(true)
    expect(uf.add()).toBe(5)
    expect(uf.connected(5, 0)).toBe(false)
  })
})

describe('connectedComponents', () => {
  it('labels components in vertex order', () => {
    expect(
      connectedComponents(5, [
        { a: 0, b: 1 },
        { a: 3, b: 4 },
      ]),
    ).toEqual([0, 0, 1, 2, 2])
  })
})

describe('findBridges', () => {
  it('finds every edge of a path', () => {
    const edges = [
      { a: 0, b: 1 },
      { a: 1, b: 2 },
    ]
    expect([...findBridges(3, edges)].sort()).toEqual([0, 1])
  })

  it('finds none in a cycle', () => {
    const edges = [
      { a: 0, b: 1 },
      { a: 1, b: 2 },
      { a: 2, b: 0 },
    ]
    expect(findBridges(3, edges).size).toBe(0)
  })

  it('treats parallel edges as a loop and ignores self-loops', () => {
    const edges = [
      { a: 0, b: 1 },
      { a: 0, b: 1 },
      { a: 1, b: 1 },
    ]
    expect(findBridges(2, edges).size).toBe(0)
  })

  it('finds the edge joining two cycles', () => {
    const edges = [
      { a: 0, b: 1 },
      { a: 1, b: 2 },
      { a: 2, b: 0 },
      { a: 2, b: 3 }, // bridge
      { a: 3, b: 4 },
      { a: 4, b: 5 },
      { a: 5, b: 3 },
    ]
    expect([...findBridges(6, edges)]).toEqual([3])
  })
})
