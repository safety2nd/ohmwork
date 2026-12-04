import { analyzeCircuit, buildNetlist, type Circuit, type Netlist, type Registry } from '../../core'
import { labelFontSize, layoutLabels } from './labels'
import { layoutNodeTags } from './nodeTags'
import { circuitBounds } from './ops'
import { fitBounds, unionBounds, type Size, type View } from './viewport'

/**
 * The view that shows the whole circuit, labels and node letters included. Labels grow when the
 * view zooms out (they have a minimum size on screen), so fit, re-measure and fit again.
 */
export function fitCircuit(
  circuit: Circuit,
  registry: Registry,
  size: Size,
  measure?: (text: string, px: number) => number,
  padding = 12,
): View | null {
  const parts = circuitBounds(circuit, registry)
  if (!parts) return null
  const analysis = analyzeCircuit(circuit, registry)
  const results = analysis.status === 'solved' ? analysis.solution.components : null
  const netlist = analysis.status !== 'empty' && analysis.netlist ? analysis.netlist : safeNetlist(circuit, registry)

  // Leave room for the direction arrow that current labels carry while the circuit is solved.
  const arrows = new Map(circuit.components.map((c) => [c.id, { arrow: '→', color: '' }]))
  let view = fitBounds(parts, size, padding)
  for (let round = 0; round < 3; round++) {
    const fontSize = labelFontSize(view.zoom)
    const tags = netlist ? layoutNodeTags(netlist, circuit, registry, fontSize * 0.8) : []
    const obstacles = tags.map((t) => t.box)
    const labels = layoutLabels(circuit, registry, results, { fontSize, obstacles, currentStyle: arrows, measure, zoom: view.zoom })
    let bounds = parts
    for (const t of tags) bounds = unionBounds(bounds, t.box)
    for (const l of labels.values()) for (const box of l.boxes) bounds = unionBounds(bounds, box)
    const next = fitBounds(bounds, size, padding)
    const settled = Math.abs(next.zoom - view.zoom) < 0.01
    view = next
    if (settled) break
  }
  return view
}

/** The netlist, or null if the circuit holds parts the registry doesn't know. */
export function safeNetlist(circuit: Circuit, registry: Registry): Netlist | null {
  try {
    return buildNetlist(circuit, registry)
  } catch {
    return null
  }
}
