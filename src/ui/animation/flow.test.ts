import { describe, expect, it } from 'vitest'
import { analyzeCircuit, defaultRegistry, examples, pointKey, toWorld, type Circuit, type ComponentDef } from '../../core'
import { computeFlows, currentArrow, type Track } from './flow'

function solved(circuit: Circuit) {
  const analysis = analyzeCircuit(circuit)
  if (analysis.status !== 'solved') throw new Error('unsolved')
  return { ...analysis, flows: computeFlows(analysis.netlist, circuit, defaultRegistry, analysis.solution) }
}

const [seriesParallel, wheatstone, twoSources] = examples.map((e) => e.circuit)

/** The wire track running between two points, in either direction. */
function segment(tracks: readonly Track[], a: [number, number], b: [number, number]): Track {
  const found = tracks.find((t) => {
    if (!t.wireId || t.points.length !== 2) return false
    const [p, q] = t.points.map((pt) => `${pt.x},${pt.y}`)
    const [x, y] = [a.join(), b.join()]
    return (p === x && q === y) || (p === y && q === x)
  })
  if (!found) throw new Error(`No wire from ${a} to ${b}`)
  return found
}

const direction = (t: Track) => `${t.points[0].x},${t.points[0].y}→${t.points[t.points.length - 1].x},${t.points[t.points.length - 1].y}`

describe('computeFlows', () => {
  it('splits the top rail of circuit 1 the way the currents divide', () => {
    const { flows, netlist } = solved(seriesParallel)
    const intoRail = segment(flows.tracks, [6, 0], [9, 0]) // carries the total current
    const middle = segment(flows.tracks, [9, 0], [14, 0]) // carries I4 + I5
    const end = segment(flows.tracks, [14, 0], [19, 0]) // carries I5
    expect(intoRail.current).toBeCloseTo(52 / 51, 12)
    expect(middle.current).toBeCloseTo(28 / 51, 12)
    expect(end.current).toBeCloseTo(12 / 51, 12)
    expect([direction(intoRail), direction(middle), direction(end)]).toEqual(['6,0→9,0', '9,0→14,0', '14,0→19,0'])
    // Colour: single-branch wire takes its branch; wire carrying a mix stays neutral.
    expect(intoRail.branch).toBe(netlist.elementBranch.R1)
    expect(middle.branch).toBeNull()
    expect(end.branch).toBe(netlist.elementBranch.R5)
  })

  it('runs component tracks in the direction of conventional current', () => {
    const { flows } = solved(seriesParallel)
    const track = (id: string) => flows.tracks.find((t) => t.componentId === id) as Track
    expect(direction(track('R3'))).toBe('9,0→9,4') // down through R3
    expect(direction(track('V1'))).toBe('0,4→0,0') // up through the source, − to +
    expect(direction(track('R2'))).toBe('6,4→2,4') // back along the bottom to V1−
    expect(track('R3').current).toBeCloseTo(24 / 51, 12)
  })

  it.each(examples.map((e) => [e.key, e.circuit] as const))('satisfies KCL at every point of %s', (_, circuit) => {
    const { flows, solution, netlist } = solved(circuit)
    const balance = new Map<string, number>()
    const add = (key: string, value: number) => balance.set(key, (balance.get(key) ?? 0) + value)
    for (const t of flows.tracks) {
      if (!t.wireId) continue
      add(pointKey(t.points[0]), -t.current) // leaves the start
      add(pointKey(t.points[t.points.length - 1]), t.current) // arrives at the end
    }
    // Component terminals: current enters a part at terminal 0, leaves at terminal 1.
    for (const c of circuit.components) {
      const def = defaultRegistry.get(c.type) as ComponentDef
      if (def.kind === 'ground') continue
      const current = solution.components[c.id].current
      const wiredHere = (p: { x: number; y: number }) => flows.tracks.some((t) => t.wireId && t.points.some((q) => q.x === p.x && q.y === p.y))
      const t0 = toWorld(def.terminals[0].position, c.position, c.rotation)
      const t1 = toWorld(def.terminals[1].position, c.position, c.rotation)
      if (wiredHere(t0)) add(pointKey(t0), -current)
      if (wiredHere(t1)) add(pointKey(t1), current)
    }
    const groundPoints = new Set(
      circuit.components.filter((c) => c.type === 'ground').map((c) => pointKey(c.position)),
    )
    const scale = Math.max(...Object.values(solution.components).map((r) => Math.abs(r.current)))
    for (const [key, value] of balance) {
      if (groundPoints.has(key)) continue // current can also leave through the ground link
      expect(Math.abs(value)).toBeLessThan(1e-9 * scale)
    }
    expect(netlist.nodes.length).toBeGreaterThan(0)
  })

  it('gives a balanced bridge no current (and so no dots) in the middle', () => {
    const balanced: Circuit = {
      ...wheatstone,
      components: wheatstone.components.map((c) =>
        c.id === 'R3' ? { ...c, params: { resistance: 200 } } : c.id === 'R4' ? { ...c, params: { resistance: 400 } } : c,
      ),
    }
    const { flows } = solved(balanced)
    expect(flows.tracks.find((t) => t.componentId === 'R5')?.current).toBe(0)
    expect(segment(flows.tracks, [4, 6], [8, 6]).current).toBe(0)
  })

  it('handles current returning through separate ground symbols', () => {
    // Circuit 3 with a second ground at the right instead of the bottom wire's right half.
    const circuit: Circuit = {
      components: [...twoSources.components, { id: 'GND2', type: 'ground', params: {}, position: { x: 16, y: 4 }, rotation: 0 }],
      wires: twoSources.wires.map((w) => (w.id === 'W4' ? { ...w, points: [{ x: 0, y: 4 }, { x: 8, y: 4 }] } : w)),
    }
    const { flows, solution } = solved(circuit)
    expect(solution.components.R3.current).toBeCloseTo(12 / 11, 12)
    // V1's return current comes along the bottom wire from R3's foot to V1−.
    expect(segment(flows.tracks, [0, 4], [8, 4]).current).toBeCloseTo(15 / 11, 12)
  })
})

describe('currentArrow', () => {
  const resistor = defaultRegistry.get('resistor') as ComponentDef
  const at = (rotation: 0 | 90 | 180 | 270) => ({ id: 'R1', type: 'resistor', params: {}, position: { x: 0, y: 0 }, rotation })
  it('points the way current flows on screen', () => {
    expect(currentArrow(at(0), resistor, 1)).toBe('→')
    expect(currentArrow(at(0), resistor, -1)).toBe('←')
    expect(currentArrow(at(90), resistor, 1)).toBe('↓')
    expect(currentArrow(at(90), resistor, -1)).toBe('↑')
    expect(currentArrow(at(0), resistor, 0)).toBe('')
  })
})
