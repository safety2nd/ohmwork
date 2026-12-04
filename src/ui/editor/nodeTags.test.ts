import { describe, expect, it } from 'vitest'
import { buildNetlist, defaultRegistry, examples } from '../../core'
import { overlaps } from './labels'
import { layoutNodeTags } from './nodeTags'
import { componentBounds } from './ops'

describe('layoutNodeTags', () => {
  it.each(examples.map((e) => [e.key, e.circuit] as const))('gives every node of %s a letter clear of the parts', (_, circuit) => {
    const netlist = buildNetlist(circuit)
    const tags = layoutNodeTags(netlist, circuit, defaultRegistry, 0.4)
    expect(tags.map((t) => t.name)).toEqual(netlist.nodes.map((n) => n.name))
    for (const tag of tags) {
      for (const c of circuit.components) {
        const def = defaultRegistry.get(c.type)
        if (def) expect(overlaps(tag.box, componentBounds(c, def))).toBe(false)
      }
      for (const other of tags) if (other !== tag) expect(overlaps(tag.box, other.box)).toBe(false)
      // Each letter sits right next to its node's top-left point.
      const anchor = netlist.nodes[tag.node].anchor
      expect(Math.hypot(tag.x - anchor.x, tag.y - anchor.y)).toBeLessThan(1)
    }
  })
})
