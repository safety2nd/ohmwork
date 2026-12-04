import type { StepStrings } from '../../i18n'
import { UnionFind } from '../netlist/unionFind'
import type { NetElement, Netlist } from '../netlist/types'
import type { Solution } from '../solver/analyze'
import {
  amps,
  bracketIfNegative,
  direction,
  elementQuantity,
  frac,
  joinTerms,
  nodeVoltage,
  num,
  numberTerm,
  ohms,
  valueSymbol,
  volts,
  type Term,
} from './latex'
import { distinctMistakes } from './practice'
import type { Exercise, Step } from './types'

/** One linear equation in the unknown node voltages: Σ coefficient × V(node) = rhs. */
export interface NodalRow {
  readonly kind: 'kcl' | 'constraint'
  readonly coefficients: ReadonlyMap<number, number>
  readonly rhs: number
}

/** A node whose voltage a voltage source fixes, relative to a node already known. */
interface KnownNode {
  readonly node: number
  readonly from: number
  readonly source: NetElement
  readonly value: number
}

interface KclEquation {
  readonly symbolic: Term[]
  readonly substituted: Term[]
  readonly coefficients: Map<number, number>
  readonly rhs: number
  readonly componentIds: string[]
  /** What each part adds: 1/R to the coefficient of a node in the group, and its share of the right-hand side. */
  readonly contributions: { componentId: string; conductance: number; resistance: number; constant: number }[]
}

/**
 * The textbook nodal plan, from the netlist alone:
 * - node voltages that voltage sources fix relative to the reference are known
 * - the remaining (unknown) nodes, grouped into supernodes where voltage sources join them
 * - one KCL row per group plus one constraint row per voltage source inside a supernode
 */
export function planNodal(netlist: Netlist) {
  const voltageSources = netlist.elements.filter((e) => e.def.kind === 'voltageSource')
  const known = new Map<number, number>([[netlist.reference, 0]])
  const knownNodes: KnownNode[] = []
  const used = new Set<NetElement>()
  const queue = [netlist.reference]
  while (queue.length > 0) {
    const node = queue.shift() as number
    for (const e of voltageSources) {
      if (used.has(e) || !e.nodes.includes(node)) continue
      const other = e.nodes[0] === node ? e.nodes[1] : e.nodes[0]
      if (known.has(other)) continue
      used.add(e)
      const v = e.def.sourceValue?.(e.params) ?? 0
      // terminal 0 is +: V(+) − V(−) = V
      const value = other === e.nodes[0] ? (known.get(node) as number) + v : (known.get(node) as number) - v
      known.set(other, value)
      knownNodes.push({ node: other, from: node, source: e, value })
      queue.push(other)
    }
  }

  const unknown = netlist.nodes.map((n) => n.index).filter((n) => !known.has(n))
  const internalSources = voltageSources.filter((e) => !used.has(e))
  const uf = new UnionFind(netlist.nodes.length)
  for (const e of internalSources) uf.union(e.nodes[0], e.nodes[1])
  const groupsByRoot = new Map<number, number[]>()
  for (const n of unknown) {
    const root = uf.find(n)
    const group = groupsByRoot.get(root)
    if (group) group.push(n)
    else groupsByRoot.set(root, [n])
  }
  const groups = [...groupsByRoot.values()]

  const equations = groups.map((group) => kclEquation(netlist, new Set(group), known))
  const constraints = groups.map((group) => internalSources.filter((e) => group.includes(e.nodes[0])))
  const rows: NodalRow[] = []
  groups.forEach((_, g) => {
    rows.push({ kind: 'kcl', coefficients: equations[g].coefficients, rhs: equations[g].rhs })
    for (const e of constraints[g]) rows.push(constraintRow(e))
  })
  return { known, knownNodes, unknown, groups, equations, constraints, rows }
}

/**
 * Nodal analysis. Works for any circuit of resistors and independent sources; returns null
 * only for component types it can't write a KCL term for.
 */
export function nodalSteps(netlist: Netlist, solution: Solution, s: StepStrings): Step[] | null {
  if (netlist.reference < 0) return null
  for (const e of netlist.elements) {
    const kind = e.def.kind
    const supported = kind === 'passive' ? Boolean(e.def.resistance) : kind === 'voltageSource' || kind === 'currentSource'
    if (!supported || e.nodes.length !== 2) return null
  }

  const v = solution.nodeVoltages
  const name = (node: number) => netlist.nodes[node].name
  const V = (node: number) => nodeVoltage(name(node))
  const wires = (nodes: readonly number[]) => nodes.flatMap((n) => netlist.nodes[n].wireIds)
  const ref = netlist.reference
  const plan = planNodal(netlist)
  const steps: Step[] = []

  // 1. Reference node.
  const refName = name(ref)
  const referenceTitle = {
    ground: () => s.referenceGround(refName),
    voltageSource: () => s.referenceVoltageSource(refName, netlist.referenceComponentId ?? ''),
    currentSource: () => s.referenceCurrentSource(refName, netlist.referenceComponentId ?? ''),
    firstNode: () => s.referenceFirstNode(refName),
    none: () => s.referenceFirstNode(refName),
  }[netlist.referenceReason]()
  steps.push({
    title: referenceTitle,
    formulaLatex: '',
    substitutedLatex: '',
    resultLatex: `${V(ref)} = ${volts(0)}`,
    highlightIds: [
      ...netlist.groundIds,
      ...(netlist.referenceComponentId ? [netlist.referenceComponentId] : []),
      ...wires([ref]),
    ],
    results: [{ quantity: { kind: 'nodeVoltage', node: ref }, value: 0 }],
  })

  // 2. Node voltages set directly by voltage sources.
  for (const k of plan.knownNodes) {
    const isPlus = k.node === k.source.nodes[0]
    const sign = isPlus ? '+' : '-'
    const sourceSymbol = valueSymbol(k.source)
    const sourceValue = k.source.def.sourceValue?.(k.source.params) ?? 0
    const fromReference = k.from === ref
    steps.push({
      title: s.knownNode(name(k.node), k.source.componentId),
      formulaLatex: fromReference
        ? `${V(k.node)} = ${isPlus ? '' : '-'}${sourceSymbol}`
        : `${V(k.node)} = ${V(k.from)} ${sign} ${sourceSymbol}`,
      substitutedLatex: fromReference
        ? ''
        : `${V(k.node)} = ${volts(plan.known.get(k.from) as number)} ${sign} ${bracketIfNegative(volts(sourceValue), sourceValue)}`,
      resultLatex: `${V(k.node)} = ${volts(k.value)}`,
      highlightIds: [k.source.componentId, ...wires([k.node])],
      results: [{ quantity: { kind: 'nodeVoltage', node: k.node }, value: k.value }],
      exercises: [
        {
          promptLatex: ask(V(k.node)),
          unit: 'V',
          answer: k.value,
          magnitude: false,
          hint: s.exercise.hintKnownNode,
          mistakes: distinctMistakes(k.value, [
            {
              value: (plan.known.get(k.from) as number) + (isPlus ? -sourceValue : sourceValue),
              message: s.exercise.sourcePolarity,
            },
          ]),
        },
      ],
    })
  }

  // 3. KCL for every unknown node or supernode, plus the supernodes' constraint equations.
  plan.groups.forEach((group, g) => {
    const equation = plan.equations[g]
    const inside = plan.constraints[g]
    steps.push({
      title:
        group.length === 1
          ? s.kcl(name(group[0]))
          : s.kclSupernode(
              group.map(name),
              inside.map((e) => e.componentId),
            ),
      formulaLatex: `${joinTerms(equation.symbolic)} = 0`,
      substitutedLatex: `${joinTerms(equation.substituted)} = 0`,
      resultLatex: rowLatex(equation.coefficients, equation.rhs, V),
      highlightIds: [...equation.componentIds, ...inside.map((e) => e.componentId), ...wires(group)],
      results: [],
      exercises: group.length === 1 ? kclExercises(equation, group[0], name(group[0]), V(group[0]), s) : undefined,
    })
    for (const e of inside) {
      steps.push({
        title: s.supernodeConstraint(e.componentId),
        formulaLatex: `${V(e.nodes[0])} - ${V(e.nodes[1])} = ${valueSymbol(e)}`,
        substitutedLatex: `${V(e.nodes[0])} - ${V(e.nodes[1])} = ${num(constraintRow(e).rhs)}`,
        resultLatex: '',
        highlightIds: [e.componentId],
        results: [],
      })
    }
  })

  // 4. Solve.
  if (plan.unknown.length === 1) {
    const [node] = plan.unknown
    const row = plan.rows[0]
    const coefficient = row.coefficients.get(node) as number
    const value = row.rhs / coefficient
    steps.push({
      title: s.solveOne(name(node)),
      formulaLatex: '',
      substitutedLatex: `${V(node)} = ${frac(num(row.rhs), num(coefficient))}`,
      resultLatex: `${V(node)} = ${volts(value)}`,
      highlightIds: wires([node]),
      results: [{ quantity: { kind: 'nodeVoltage', node }, value }],
      exercises: [
        {
          promptLatex: ask(V(node)),
          unit: 'V',
          answer: value,
          magnitude: false,
          hint: s.exercise.hintSolveOne,
          mistakes: distinctMistakes(value, [
            { value: coefficient / row.rhs, message: s.exercise.solveUpsideDown },
            { value: row.rhs * coefficient, message: s.exercise.solveUpsideDown },
          ]),
        },
      ],
    })
  } else if (plan.unknown.length > 1) {
    const unknowns = plan.unknown
    const matrix = plan.rows.map((row) => unknowns.map((n) => num(row.coefficients.get(n) ?? 0)).join(' & '))
    steps.push({
      title: s.system,
      formulaLatex: `\\begin{cases} ${plan.rows.map((row) => rowLatex(row.coefficients, row.rhs, V)).join(' \\\\ ')} \\end{cases}`,
      substitutedLatex:
        `\\begin{bmatrix} ${matrix.join(' \\\\ ')} \\end{bmatrix}` +
        `\\begin{bmatrix} ${unknowns.map(V).join(' \\\\ ')} \\end{bmatrix} = ` +
        `\\begin{bmatrix} ${plan.rows.map((row) => num(row.rhs)).join(' \\\\ ')} \\end{bmatrix}`,
      resultLatex: '',
      highlightIds: wires(unknowns),
      results: [],
    })
    // The solver has already solved this system; the step reports its answer.
    steps.push({
      title: s.solveMany,
      formulaLatex: '',
      substitutedLatex: '',
      resultLatex: `\\begin{aligned} ${unknowns.map((n) => `${V(n)} &= ${volts(v[n])}`).join(' \\\\ ')} \\end{aligned}`,
      highlightIds: wires(unknowns),
      results: unknowns.map((node) => ({ quantity: { kind: 'nodeVoltage', node }, value: v[node] }) as const),
      exercises: unknowns.map(
        (node): Exercise => ({
          promptLatex: ask(V(node)),
          unit: 'V',
          answer: v[node],
          magnitude: false,
          hint: s.exercise.hintSolveMany,
          mistakes: [],
        }),
      ),
    })
  }

  // 5. Branch currents from Ohm's law, flowing from the higher node voltage to the lower one.
  const currents = new Map<string, number>() // component convention: into terminal 0
  for (const e of netlist.elements) {
    if (e.def.kind === 'currentSource') currents.set(e.componentId, e.def.sourceValue?.(e.params) ?? 0)
    if (e.def.kind !== 'passive') continue
    const [a, b] = e.nodes
    const id = e.componentId
    const symbol = elementQuantity('I', id)
    if (a === b) {
      currents.set(id, 0)
      steps.push({
        title: s.shorted(id, name(a)),
        formulaLatex: '',
        substitutedLatex: '',
        resultLatex: `${symbol} = ${amps(0)}`,
        highlightIds: [id],
        results: [{ quantity: { kind: 'current', componentIds: [id], from: a, to: b }, value: 0 }],
      })
      continue
    }
    const resistance = e.def.resistance?.(e.params) ?? Number.NaN
    const [from, to] = v[a] >= v[b] ? [a, b] : [b, a]
    const current = (v[from] - v[to]) / resistance
    currents.set(id, from === a ? current : -current)
    steps.push({
      title: s.branchCurrent(id),
      formulaLatex: `${symbol} = ${frac(`${V(from)} - ${V(to)}`, valueSymbol(e))}`,
      substitutedLatex: `${symbol} = ${frac(`${volts(v[from])} - ${bracketIfNegative(volts(v[to]), v[to])}`, ohms(resistance))}`,
      resultLatex: `${symbol} = ${amps(current)}${direction(name(from), name(to))}`,
      highlightIds: [id],
      results: [{ quantity: { kind: 'current', componentIds: [id], from, to }, value: current }],
      exercises: [
        {
          promptLatex: ask(symbol) + direction(name(from), name(to)),
          unit: 'A',
          answer: current,
          magnitude: true,
          hint: s.exercise.hintBranchCurrent,
          mistakes: distinctMistakes(
            current,
            [
              { value: v[from] / resistance, message: s.exercise.singleNodeVoltage(id) },
              { value: v[to] / resistance, message: s.exercise.singleNodeVoltage(id) },
              { value: (v[from] + v[to]) / resistance, message: s.exercise.addedVoltages },
            ],
            true,
          ),
        },
      ],
    })
  }

  // 6. Currents through voltage sources: from a series partner, or from KCL at one of their nodes.
  const pending = netlist.elements.filter((e) => e.def.kind === 'voltageSource')
  let progress = true
  while (pending.length > 0 && progress) {
    progress = false
    for (const source of [...pending]) {
      const step = voltageSourceCurrentStep(netlist, source, currents, s)
      if (!step) continue
      steps.push(step)
      pending.splice(pending.indexOf(source), 1)
      progress = true
    }
  }
  if (pending.length > 0) return null

  // 7. Voltages across current sources.
  for (const e of netlist.elements.filter((x) => x.def.kind === 'currentSource')) {
    const [tail, head] = e.nodes
    const voltage = v[head] - v[tail]
    const symbol = elementQuantity('V', e.componentId)
    steps.push({
      title: s.currentSourceVoltage(e.componentId),
      formulaLatex: `${symbol} = ${V(head)} - ${V(tail)}`,
      substitutedLatex: `${symbol} = ${volts(v[head])} - ${bracketIfNegative(volts(v[tail]), v[tail])}`,
      resultLatex: `${symbol} = ${volts(voltage)}`,
      highlightIds: [e.componentId],
      results: [{ quantity: { kind: 'voltage', from: head, to: tail }, value: voltage }],
      exercises: [
        {
          promptLatex: ask(symbol),
          unit: 'V',
          answer: voltage,
          magnitude: false,
          hint: s.exercise.hintCurrentSourceVoltage,
          mistakes: [],
        },
      ],
    })
  }

  return steps
}

/** Sum of currents leaving the group S through resistors and current sources = 0. */
function kclEquation(netlist: Netlist, S: ReadonlySet<number>, known: ReadonlyMap<number, number>): KclEquation {
  const V = (node: number) => nodeVoltage(netlist.nodes[node].name)
  const symbolic: Term[] = []
  const substituted: Term[] = []
  const coefficients = new Map<number, number>()
  const add = (node: number, value: number) => coefficients.set(node, (coefficients.get(node) ?? 0) + value)
  let rhs = 0
  const componentIds: string[] = []
  const contributions: KclEquation['contributions'] = []

  for (const e of netlist.elements) {
    if (e.def.kind === 'voltageSource') continue // inside a supernode or between known nodes
    const in0 = S.has(e.nodes[0])
    const in1 = S.has(e.nodes[1])
    if (in0 === in1) continue
    const x = in0 ? e.nodes[0] : e.nodes[1]
    const y = in0 ? e.nodes[1] : e.nodes[0]
    componentIds.push(e.componentId)

    if (e.def.kind === 'passive') {
      const r = e.def.resistance?.(e.params) ?? Number.NaN
      const yKnown = known.get(y)
      symbolic.push({
        sign: 1,
        tex: frac(y === netlist.reference ? V(x) : `${V(x)} - ${V(y)}`, valueSymbol(e)),
      })
      let numerator = V(x)
      if (yKnown === undefined) numerator += ` - ${V(y)}`
      else if (yKnown !== 0) numerator += yKnown > 0 ? ` - ${num(yKnown)}` : ` + ${num(-yKnown)}`
      substituted.push({ sign: 1, tex: frac(numerator, num(r)) })
      add(x, 1 / r)
      if (yKnown === undefined) add(y, -1 / r)
      else rhs += yKnown / r
      contributions.push({ componentId: e.componentId, conductance: 1 / r, resistance: r, constant: yKnown === undefined ? 0 : yKnown / r })
    } else {
      // Current flows through the source from terminal 0 (tail) to terminal 1 (head).
      const value = e.def.sourceValue?.(e.params) ?? 0
      const leaving = x === e.nodes[0] ? 1 : -1
      symbolic.push({ sign: leaving, tex: valueSymbol(e) })
      substituted.push(numberTerm(leaving * value))
      rhs -= leaving * value
      contributions.push({ componentId: e.componentId, conductance: 0, resistance: Number.POSITIVE_INFINITY, constant: -leaving * value })
    }
  }
  return { symbolic, substituted, coefficients, rhs, componentIds, contributions }
}

/**
 * Practice for KCL at a single node: the coefficient of the node's own voltage (each resistor
 * touching it adds 1/R), then the right-hand side (known voltages over R, and source currents).
 */
function kclExercises(equation: KclEquation, node: number, nodeName: string, nodeTex: string, s: StepStrings): Exercise[] {
  const coefficient = equation.coefficients.get(node) ?? 0
  const resistors = equation.contributions.filter((c) => c.conductance > 0)
  const terms = equation.contributions.filter((c) => c.constant !== 0)
  return [
    {
      promptLatex: ask(s.exercise.coefficientPrompt(nodeTex)),
      unit: 'S',
      answer: coefficient,
      magnitude: false,
      hint: s.exercise.hintCoefficient(nodeName),
      mistakes: distinctMistakes(coefficient, [
        ...resistors.map((c) => ({ value: coefficient - c.conductance, message: s.exercise.leftOut(c.componentId, nodeName) })),
        { value: resistors.reduce((sum, c) => sum + c.resistance, 0), message: s.exercise.resistancesNotConductances },
      ]),
    },
    {
      promptLatex: ask(s.exercise.constantPrompt),
      unit: 'A',
      answer: equation.rhs,
      magnitude: false,
      hint: s.exercise.hintConstant,
      mistakes: distinctMistakes(
        equation.rhs,
        terms.map((c) => ({ value: equation.rhs - 2 * c.constant, message: s.exercise.constantSign })),
      ),
    },
  ]
}

/** The question form of a symbol: "V_A = ?". */
function ask(symbol: string): string {
  return `${symbol} = \\,?`
}

function constraintRow(source: NetElement): NodalRow {
  return {
    kind: 'constraint',
    coefficients: new Map([
      [source.nodes[0], 1],
      [source.nodes[1], -1],
    ]),
    rhs: source.def.sourceValue?.(source.params) ?? 0,
  }
}

/** "0.0153\,V_B - 0.002\,V_C = 0.1" */
function rowLatex(coefficients: ReadonlyMap<number, number>, rhs: number, V: (node: number) => string): string {
  const terms: Term[] = []
  for (const [node, c] of [...coefficients].sort((p, q) => p[0] - q[0])) {
    if (c === 0) continue
    const magnitude = Math.abs(c)
    const coefficient = num(magnitude) === '1' ? '' : `${num(magnitude)}\\,`
    terms.push({ sign: c < 0 ? -1 : 1, tex: `${coefficient}${V(node)}` })
  }
  return `${joinTerms(terms)} = ${num(rhs)}`
}

/**
 * The current through a voltage source, once enough other currents are known. Returns null if
 * it can't be found yet (another source's current is needed first).
 */
function voltageSourceCurrentStep(
  netlist: Netlist,
  source: NetElement,
  currents: Map<string, number>,
  s: StepStrings,
): Step | null {
  const id = source.componentId
  const name = (node: number) => netlist.nodes[node].name
  const symbolOf = (e: NetElement) =>
    e.def.kind === 'currentSource' ? valueSymbol(e) : elementQuantity('I', e.componentId)
  const element = (componentId: string) => netlist.elements.find((e) => e.componentId === componentId) as NetElement
  const finish = (
    current: number,
    title: string,
    formula: string,
    substituted: string,
    extraIds: string[],
    hint: string,
    mistakes: { value: number; message: string }[] = [],
  ): Step => {
    currents.set(id, current)
    // Report the size of the current and the way it flows through the source.
    const [from, to] = current >= 0 ? [source.nodes[0], source.nodes[1]] : [source.nodes[1], source.nodes[0]]
    const size = Math.abs(current)
    const arrow = direction(name(from), name(to))
    return {
      title,
      formulaLatex: formula,
      substitutedLatex: substituted,
      resultLatex: `${elementQuantity('I', id)} = ${amps(size)}${arrow}`,
      highlightIds: [id, ...extraIds],
      results: [{ quantity: { kind: 'current', componentIds: [id], from, to }, value: size }],
      exercises: [
        {
          promptLatex: `${elementQuantity('I', id)} = \\,?${arrow}`,
          unit: 'A',
          answer: size,
          magnitude: true,
          hint,
          mistakes: distinctMistakes(size, mistakes, true),
        },
      ],
    }
  }

  // In series with something whose current is known: the same current.
  const branch = netlist.branches[netlist.elementBranch[id]]
  const self = branch.elements.find((b) => b.componentId === id)
  const partners = branch.elements.filter((b) => b.componentId !== id && currents.has(b.componentId))
  const partner = partners.find((b) => element(b.componentId).def.kind !== 'voltageSource') ?? partners[0]
  if (self && partner) {
    const current = self.sign * partner.sign * (currents.get(partner.componentId) as number)
    const partnerElement = element(partner.componentId)
    return finish(
      current,
      s.sourceInSeries(id, partner.componentId),
      `${elementQuantity('I', id)} = ${symbolOf(partnerElement)}`,
      '',
      [partner.componentId],
      s.exercise.hintSeriesCurrent,
    )
  }

  // Otherwise KCL at one of its nodes, once every other current there is known.
  const candidates = [...source.nodes].sort((p, q) => Number(p === netlist.reference) - Number(q === netlist.reference))
  for (const node of candidates) {
    const others = netlist.elements.filter(
      (e) => e !== source && e.nodes.includes(node) && !(e.nodes[0] === node && e.nodes[1] === node),
    )
    if (others.some((e) => !currents.has(e.componentId))) continue
    // Current leaving `node` into each other element; KCL says the source supplies their sum.
    const leaving = others.map((e) => {
      const c = currents.get(e.componentId) as number
      return { e, value: e.nodes[0] === node ? c : -c }
    })
    const intoNode = leaving.reduce((sum, l) => sum + l.value, 0)
    const current = node === source.nodes[0] ? -intoNode : intoNode
    // The formula gives the current in the direction it actually flows, so flip the terms when
    // the current runs from the node into the source rather than out of it.
    const flip = intoNode < 0
    const terms = (tex: (l: (typeof leaving)[number]) => string) =>
      joinTerms(leaving.map((l) => ({ sign: l.value < 0 !== flip ? -1 : 1, tex: tex(l) })))
    return finish(
      current,
      s.sourceKcl(id, name(node)),
      `${elementQuantity('I', id)} = ${terms((l) => symbolOf(l.e))}`,
      `${elementQuantity('I', id)} = ${terms((l) => amps(Math.abs(l.value)))}`,
      others.map((e) => e.componentId),
      s.exercise.hintSourceKcl(name(node)),
      [
        // Leaving out one of the other currents.
        ...leaving.map((l) => ({ value: Math.abs(intoNode - l.value), message: s.exercise.leftOutCurrent(l.e.componentId) })),
        // Adding sizes when one of them flows the other way.
        { value: leaving.reduce((sum, l) => sum + Math.abs(l.value), 0), message: s.exercise.currentDirection(name(node)) },
      ],
    )
  }
  return null
}
