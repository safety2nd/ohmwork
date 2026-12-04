import { describe, expect, it } from 'vitest'
import { analyzeCircuit, examples, generateSteps } from '../../core'
import { strings } from '../../i18n'
import { highlightOf } from './highlight'

describe('highlightOf', () => {
  it('lights the parts around node B, and node B itself, for KCL at B', () => {
    const analysis = analyzeCircuit(examples[1].circuit)
    if (analysis.status !== 'solved') throw new Error('unsolved')
    const steps = generateSteps(analysis.netlist, analysis.solution)?.steps ?? []
    const kclB = steps.find((s) => s.title === strings.steps.kcl('B'))
    if (!kclB) throw new Error('no KCL step at B')
    const h = highlightOf(kclB, analysis.netlist)
    expect(['R1', 'R3', 'R5'].every((id) => h.ids.has(id))).toBe(true)
    expect(h.ids.has('R2')).toBe(false)
    expect([...h.nodes].map((n) => analysis.netlist.nodes[n].name)).toEqual(['B'])
  })

  it('lights only parts (no nodes) for a series-parallel collapse', () => {
    const analysis = analyzeCircuit(examples[0].circuit)
    if (analysis.status !== 'solved') throw new Error('unsolved')
    const first = generateSteps(analysis.netlist, analysis.solution)?.steps[0]
    if (!first) throw new Error('no steps')
    const h = highlightOf(first, analysis.netlist)
    expect([...h.ids].sort()).toEqual(['R3', 'R4', 'R5'])
    expect(h.nodes.size).toBe(0)
  })
})
