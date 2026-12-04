import type { StepStrings } from '../../i18n'
import type { NetElement, Netlist } from '../netlist/types'
import type { Solution } from '../solver/analyze'
import { amps, direction, elementQuantity, frac, labelled, ohms, valueSymbol, volts } from './latex'
import { distinctMistakes } from './practice'
import type { Exercise, Step, StepResult } from './types'
import { checkSteps } from './verify'

/** A resistor in the shrinking network: an original one, or the equivalent of a group. */
interface Item {
  readonly kind: 'original' | 'series' | 'parallel'
  readonly a: number
  readonly b: number
  readonly resistance: number
  readonly members: readonly Item[]
  /** Series: the nodes along the chain from a to b (one more than members). Otherwise [a, b]. */
  readonly path: readonly number[]
  /** Original components inside, in netlist order. */
  readonly componentIds: readonly string[]
}

interface Names {
  /** Plain-text name for titles: R1, Rp, Req. */
  readonly label: string
  /** LaTeX symbols for its resistance, voltage and current. */
  readonly r: string
  readonly v: string
  readonly i: string
}

/** How current flows through an item once it is known: from → to, with V(from) − V(to) and the current. */
interface Flow {
  readonly from: number
  readonly to: number
  readonly v: number
  readonly i: number
}

/**
 * Series–parallel reduction for circuits with exactly one source and only resistors otherwise.
 * Returns null when the circuit doesn't reduce that way (e.g. a bridge), so the caller can fall
 * back to nodal analysis.
 */
export function reductionSteps(netlist: Netlist, solution: Solution, s: StepStrings): Step[] | null {
  const sources = netlist.elements.filter((e) => e.def.kind === 'voltageSource' || e.def.kind === 'currentSource')
  if (sources.length !== 1) return null
  const source = sources[0]
  const resistors = netlist.elements.filter((e) => e !== source)
  if (resistors.length === 0 || resistors.some((e) => e.def.kind !== 'passive' || !e.def.resistance)) return null

  // Current leaves the source at `plus` and comes back at `minus`.
  const isVoltageSource = source.def.kind === 'voltageSource'
  const plus = isVoltageSource ? source.nodes[0] : source.nodes[1]
  const minus = isVoltageSource ? source.nodes[1] : source.nodes[0]
  if (plus === minus) return null
  const ports = new Set([plus, minus])
  const order = new Map(netlist.elements.map((e, i) => [e.componentId, i]))
  const byOrder = (ids: string[]) => ids.sort((x, y) => (order.get(x) ?? 0) - (order.get(y) ?? 0))

  // 1. Reduce: one parallel group or series chain per step, until one resistor is left.
  const originals = new Map<Item, NetElement>()
  let items: Item[] = resistors.map((e) => {
    const item: Item = {
      kind: 'original',
      a: e.nodes[0],
      b: e.nodes[1],
      resistance: e.def.resistance?.(e.params) ?? Number.NaN,
      members: [],
      path: [e.nodes[0], e.nodes[1]],
      componentIds: [e.componentId],
    }
    originals.set(item, e)
    return item
  })
  const created: Item[] = []
  while (items.length > 1) {
    if (items.some((item) => item.a === item.b)) return null
    const group = findParallel(items)
    let next: Item | null = null
    if (group) {
      next = {
        kind: 'parallel',
        a: group[0].a,
        b: group[0].b,
        resistance: 1 / group.reduce((sum, m) => sum + 1 / m.resistance, 0),
        members: group,
        path: [group[0].a, group[0].b],
        componentIds: byOrder(group.flatMap((m) => m.componentIds)),
      }
    } else {
      const chain = findSeries(items, ports)
      if (chain) {
        next = {
          kind: 'series',
          a: chain.nodes[0],
          b: chain.nodes[chain.nodes.length - 1],
          resistance: chain.items.reduce((sum, m) => sum + m.resistance, 0),
          members: chain.items,
          path: chain.nodes,
          componentIds: byOrder(chain.items.flatMap((m) => m.componentIds)),
        }
      }
    }
    if (!next) return null
    items = replaceMembers(items, next)
    created.push(next)
  }
  const root = items[0]
  if (!ports.has(root.a) || !ports.has(root.b) || root.a === root.b) return null

  // 2. Names: Rp, Rs for intermediate groups (numbered when there are several), Req for the last.
  const names = new Map<Item, Names>()
  for (const [item, e] of originals) {
    names.set(item, {
      label: e.componentId,
      r: valueSymbol(e),
      v: elementQuantity('V', e.componentId),
      i: elementQuantity('I', e.componentId),
    })
  }
  const intermediate = created.slice(0, -1)
  const counts = { parallel: 0, series: 0 }
  const totals = {
    parallel: intermediate.filter((c) => c.kind === 'parallel').length,
    series: intermediate.filter((c) => c.kind === 'series').length,
  }
  for (const item of created) {
    let tag = 'eq'
    if (item !== root) {
      const kind = item.kind as 'parallel' | 'series'
      const letter = kind === 'parallel' ? 'p' : 's'
      counts[kind]++
      tag = totals[kind] === 1 ? letter : `${letter}${counts[kind]}`
    }
    names.set(item, { label: `R${tag}`, r: labelled('R', tag), v: labelled('V', tag), i: labelled('I', tag) })
  }
  // The whole network sees the source's voltage and carries the source's current.
  const rootNames = names.get(root) as Names
  names.set(root, {
    ...rootNames,
    v: isVoltageSource ? valueSymbol(source) : elementQuantity('V', source.componentId),
    i: isVoltageSource ? labelled('I', 'tot') : valueSymbol(source),
  })
  const nameOf = (item: Item) => names.get(item) as Names
  const nodeName = (node: number) => netlist.nodes[node].name

  const steps: Step[] = []

  // 3. One step per collapse.
  for (const item of created) {
    const n = nameOf(item)
    const members = item.members.map(nameOf)
    const values = item.members.map((m) => ohms(m.resistance))
    let formula: string
    let substituted: string
    if (item.kind === 'series') {
      formula = `${n.r} = ${members.map((m) => m.r).join(' + ')}`
      substituted = `${n.r} = ${values.join(' + ')}`
    } else if (item.members.length === 2) {
      formula = `${n.r} = ${frac(`${members[0].r}\\,${members[1].r}`, `${members[0].r} + ${members[1].r}`)}`
      substituted = `${n.r} = ${frac(`${values[0]} \\cdot ${values[1]}`, `${values[0]} + ${values[1]}`)}`
    } else {
      formula = `${frac('1', n.r)} = ${members.map((m) => frac('1', m.r)).join(' + ')}`
      substituted = `${frac('1', n.r)} = ${values.map((v) => frac('1', v)).join(' + ')}`
    }
    const results: StepResult[] = [
      {
        quantity: { kind: 'resistance', componentIds: item.componentIds, from: item.a, to: item.b },
        value: item.resistance,
      },
    ]
    if (item === root) results.push({ quantity: { kind: 'equivalentResistance' }, value: item.resistance })
    const sum = item.members.reduce((total, m) => total + m.resistance, 0)
    const parallel = 1 / item.members.reduce((total, m) => total + 1 / m.resistance, 0)
    const labels = members.map((m) => m.label)
    const exercise: Exercise =
      item.kind === 'series'
        ? {
            promptLatex: ask(n.r),
            unit: 'Ω',
            answer: item.resistance,
            magnitude: false,
            hint: s.exercise.hintSeries,
            mistakes: distinctMistakes(item.resistance, [{ value: parallel, message: s.exercise.seriesAsParallel(labels) }]),
          }
        : {
            promptLatex: ask(n.r),
            unit: 'Ω',
            answer: item.resistance,
            magnitude: false,
            hint: s.exercise.hintParallel,
            mistakes: distinctMistakes(item.resistance, [
              { value: sum, message: s.exercise.parallelAsSeries(labels) },
              ...(item.members.length === 2
                ? [{ value: item.members[0].resistance * item.members[1].resistance, message: s.exercise.productNotDivided }]
                : []),
            ]),
          }
    steps.push({
      title: (item.kind === 'series' ? s.series : s.parallel)(labels),
      formulaLatex: formula,
      substitutedLatex: substituted,
      resultLatex: `${n.r} = ${ohms(item.resistance)}`,
      highlightIds: item.componentIds,
      results,
      exercises: [exercise],
    })
  }

  // 4. Ohm's law for the whole circuit.
  const sourceValue = source.def.sourceValue?.(source.params) ?? 0
  const rootN = nameOf(root)
  let rootFlow: Flow
  if (isVoltageSource) {
    const current = sourceValue / root.resistance
    rootFlow = { from: plus, to: minus, v: sourceValue, i: current }
    steps.push({
      title: s.totalCurrent(source.componentId),
      formulaLatex: `${rootN.i} = ${frac(rootN.v, rootN.r)}`,
      substitutedLatex: `${rootN.i} = ${frac(volts(sourceValue), ohms(root.resistance))}`,
      resultLatex: `${rootN.i} = ${amps(current)}`,
      highlightIds: [source.componentId, ...root.componentIds],
      results: [
        { quantity: { kind: 'current', componentIds: [source.componentId], from: minus, to: plus }, value: current },
        { quantity: { kind: 'current', componentIds: root.componentIds, from: plus, to: minus }, value: current },
        { quantity: { kind: 'equivalentResistance' }, value: root.resistance },
      ],
      exercises: [
        {
          promptLatex: ask(rootN.i),
          unit: 'A',
          answer: current,
          magnitude: false,
          hint: s.exercise.hintOhmCurrent,
          mistakes: distinctMistakes(current, [
            { value: sourceValue * root.resistance, message: s.exercise.ohmMultiplied },
            { value: root.resistance / sourceValue, message: s.exercise.ohmUpsideDown },
          ]),
        },
      ],
    })
  } else {
    const voltage = sourceValue * root.resistance
    rootFlow = { from: plus, to: minus, v: voltage, i: sourceValue }
    steps.push({
      title: s.sourceVoltage(source.componentId),
      formulaLatex: `${rootN.v} = ${rootN.i}\\,${rootN.r}`,
      substitutedLatex: `${rootN.v} = ${amps(sourceValue)} \\cdot ${ohms(root.resistance)}`,
      resultLatex: `${rootN.v} = ${volts(voltage)}`,
      highlightIds: [source.componentId, ...root.componentIds],
      results: [
        { quantity: { kind: 'voltage', from: plus, to: minus }, value: voltage },
        { quantity: { kind: 'current', componentIds: root.componentIds, from: plus, to: minus }, value: sourceValue },
        { quantity: { kind: 'equivalentResistance' }, value: root.resistance },
      ],
      exercises: [
        {
          promptLatex: ask(rootN.v),
          unit: 'V',
          answer: voltage,
          magnitude: false,
          hint: s.exercise.hintOhmVoltage,
          mistakes: distinctMistakes(voltage, [{ value: sourceValue / root.resistance, message: s.exercise.ohmDivided }]),
        },
      ],
    })
  }

  // 5. Expand back, newest group first: voltage divider inside series groups, current divider
  //    inside parallel groups.
  const flows = new Map<Item, Flow>([[root, rootFlow]])
  for (const item of [...created].reverse()) {
    const flow = flows.get(item) as Flow
    const group = nameOf(item)
    const forward = flow.from === item.a
    const path = forward ? item.path : [...item.path].reverse()
    const members = forward ? item.members : [...item.members].reverse()
    members.forEach((member, k) => {
      const m = nameOf(member)
      const from = item.kind === 'series' ? path[k] : flow.from
      const to = item.kind === 'series' ? path[k + 1] : flow.to
      const arrow = direction(nodeName(from), nodeName(to))
      let memberFlow: Flow
      let step: Omit<Step, 'results' | 'highlightIds'>
      if (item.kind === 'series') {
        memberFlow = { from, to, v: (flow.v * member.resistance) / item.resistance, i: flow.i }
        step = {
          title: s.voltageDivider(m.label),
          formulaLatex: `${m.v} = ${group.v}\\,${frac(m.r, group.r)}`,
          substitutedLatex: `${m.v} = ${volts(flow.v)} \\cdot ${frac(ohms(member.resistance), ohms(item.resistance))}`,
          resultLatex: lines(`${m.v} = ${volts(memberFlow.v)}`, `${m.i} = ${group.i} = ${amps(memberFlow.i)}${arrow}`),
          exercises: [
            {
              promptLatex: ask(m.v),
              unit: 'V',
              answer: memberFlow.v,
              magnitude: false,
              hint: s.exercise.hintVoltageDivider,
              mistakes: distinctMistakes(memberFlow.v, [
                { value: (flow.v * item.resistance) / member.resistance, message: s.exercise.voltageDividerFlipped },
                { value: flow.v, message: s.exercise.wholeVoltage(m.label) },
              ]),
            },
          ],
        }
      } else {
        memberFlow = { from, to, v: flow.v, i: (flow.i * item.resistance) / member.resistance }
        step = {
          title: s.currentDivider(m.label),
          formulaLatex: `${m.i} = ${group.i}\\,${frac(group.r, m.r)}`,
          substitutedLatex: `${m.i} = ${amps(flow.i)} \\cdot ${frac(ohms(item.resistance), ohms(member.resistance))}`,
          resultLatex: lines(`${m.i} = ${amps(memberFlow.i)}${arrow}`, `${m.v} = ${group.v} = ${volts(memberFlow.v)}`),
          exercises: [
            {
              promptLatex: ask(m.i) + arrow,
              unit: 'A',
              answer: memberFlow.i,
              magnitude: false,
              hint: s.exercise.hintCurrentDivider,
              mistakes: distinctMistakes(memberFlow.i, [
                { value: (flow.i * member.resistance) / item.resistance, message: s.exercise.currentDividerFlipped },
                { value: flow.i, message: s.exercise.wholeCurrent(m.label) },
                { value: flow.i / item.members.length, message: s.exercise.equalSplit },
              ]),
            },
          ],
        }
      }
      flows.set(member, memberFlow)
      steps.push({
        ...step,
        highlightIds: member.componentIds,
        results: [
          { quantity: { kind: 'voltage', from, to }, value: memberFlow.v },
          { quantity: { kind: 'current', componentIds: member.componentIds, from, to }, value: memberFlow.i },
        ],
      })
    })
  }

  // The explanation must agree with the solver; if it somehow doesn't, use nodal analysis instead.
  return checkSteps(netlist, solution, steps).length === 0 ? steps : null
}

/** The question form of a symbol: "R_p = ?". */
function ask(symbol: string): string {
  return `${symbol} = \\,?`
}

/** Several results, one per line, left-aligned (one long line doesn't fit a phone). */
function lines(...statements: string[]): string {
  return `\\begin{aligned} ${statements.map((st) => `&${st}`).join(' \\\\ ')} \\end{aligned}`
}

/** The first set of two or more items joining the same two nodes. */
function findParallel(items: readonly Item[]): Item[] | null {
  const key = (item: Item) => (item.a < item.b ? `${item.a}-${item.b}` : `${item.b}-${item.a}`)
  const groups = new Map<string, Item[]>()
  for (const item of items) {
    const list = groups.get(key(item))
    if (list) list.push(item)
    else groups.set(key(item), [item])
  }
  for (const item of items) {
    const group = groups.get(key(item)) as Item[]
    if (group.length >= 2) return group
  }
  return null
}

/** The first chain of two or more items through nodes that touch nothing else (and aren't the source's). */
function findSeries(items: readonly Item[], ports: ReadonlySet<number>): { items: Item[]; nodes: number[] } | null {
  const at = new Map<number, Item[]>()
  for (const item of items) {
    for (const node of [item.a, item.b]) {
      const list = at.get(node)
      if (list) list.push(item)
      else at.set(node, [item])
    }
  }
  const internal = (node: number): boolean => {
    const list = at.get(node)
    return !ports.has(node) && list !== undefined && list.length === 2 && list[0] !== list[1]
  }

  for (const start of items) {
    if (!internal(start.a) && !internal(start.b)) continue
    const chain = [start]
    const nodes = [start.a, start.b]
    const grow = (forward: boolean): boolean => {
      for (;;) {
        const end = forward ? nodes[nodes.length - 1] : nodes[0]
        if (!internal(end)) return true
        const endItem = forward ? chain[chain.length - 1] : chain[0]
        const next = (at.get(end) as Item[]).find((item) => item !== endItem) as Item
        if (chain.includes(next)) return false // a closed loop with no way in: not reducible
        const exit = next.a === end ? next.b : next.a
        if (forward) {
          chain.push(next)
          nodes.push(exit)
        } else {
          chain.unshift(next)
          nodes.unshift(exit)
        }
      }
    }
    if (!grow(true) || !grow(false)) return null
    return { items: chain, nodes }
  }
  return null
}

/** Swap a group's members for the group, keeping it where its first member was. */
function replaceMembers(items: readonly Item[], group: Item): Item[] {
  const members = new Set(group.members)
  const result: Item[] = []
  let placed = false
  for (const item of items) {
    if (!members.has(item)) result.push(item)
    else if (!placed) {
      result.push(group)
      placed = true
    }
  }
  return result
}
