import type { ComponentDef } from '../registry'

/** Marks the reference node (0 V). All ground symbols are the same node. */
export const ground: ComponentDef = {
  type: 'ground',
  kind: 'ground',
  prefix: 'GND',
  terminals: [{ name: 'gnd', position: { x: 0, y: 0 } }],
  params: [],
  symbol: {
    strokes: ['M 0 0 L 0 0.6', 'M -0.8 0.6 L 0.8 0.6', 'M -0.5 0.9 L 0.5 0.9', 'M -0.2 1.2 L 0.2 1.2'],
    fills: [],
    bounds: { x: -0.8, y: 0, width: 1.6, height: 1.3 },
  },
  animation: { kind: 'none' },
  extraUnknowns: 0,
  stamp() {
    // The netlist makes the ground node the reference; nothing to add to the system.
  },
  current(ctx) {
    return ctx.scalar.zero
  },
}
