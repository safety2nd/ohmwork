/** Disjoint sets over the integers 0..size-1, with path halving and union by size. */
export class UnionFind {
  private readonly parent: number[] = []
  private readonly size: number[] = []

  constructor(count = 0) {
    for (let i = 0; i < count; i++) this.add()
  }

  /** Add a new singleton set and return its element. */
  add(): number {
    const id = this.parent.length
    this.parent.push(id)
    this.size.push(1)
    return id
  }

  find(x: number): number {
    let node = x
    while (this.parent[node] !== node) {
      const grandparent = this.parent[this.parent[node]]
      this.parent[node] = grandparent
      node = grandparent
    }
    return node
  }

  /** Merge the sets of a and b. Returns false when they were already one set. */
  union(a: number, b: number): boolean {
    let ra = this.find(a)
    let rb = this.find(b)
    if (ra === rb) return false
    if (this.size[ra] < this.size[rb]) [ra, rb] = [rb, ra]
    this.parent[rb] = ra
    this.size[ra] += this.size[rb]
    return true
  }

  connected(a: number, b: number): boolean {
    return this.find(a) === this.find(b)
  }
}
