import type { Netlist, Step } from '../../core'

export interface Highlight {
  /** Component and wire ids to draw highlighted. Everything else is dimmed. */
  readonly ids: ReadonlySet<string>
  /** Node indices whose letters to highlight: nodes with a highlighted wire. */
  readonly nodes: ReadonlySet<number>
}

export function highlightOf(step: Step, netlist: Netlist): Highlight {
  const ids = new Set(step.highlightIds)
  const nodes = new Set(netlist.nodes.filter((n) => n.wireIds.some((w) => ids.has(w))).map((n) => n.index))
  return { ids, nodes }
}
