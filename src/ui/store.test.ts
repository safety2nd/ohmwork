import { describe, expect, it } from 'vitest'
import { examples } from '../core'
import { createEditorStore } from './store'

const [seriesParallel, wheatstone] = examples.map((e) => e.circuit)

describe('editor store', () => {
  it('opens on the given circuit with nothing to undo', () => {
    const store = createEditorStore(seriesParallel)
    expect(store.getState().circuit).toBe(seriesParallel)
    expect(store.getState().past).toEqual([])
  })

  it('places a component, selects it and returns to the select tool', () => {
    const store = createEditorStore(seriesParallel)
    store.getState().setTool({ kind: 'place', type: 'resistor' })
    store.getState().placeComponent('resistor', { x: 30, y: 0 })
    const s = store.getState()
    expect(s.circuit.components.map((c) => c.id)).toContain('R6')
    expect(s.selection).toEqual({ kind: 'component', id: 'R6' })
    expect(s.tool).toEqual({ kind: 'select' })
  })

  it('undoes and redoes edits in order', () => {
    const store = createEditorStore(seriesParallel)
    const { setParam } = store.getState()
    setParam('R3', 'resistance', 20)
    setParam('R3', 'resistance', 30)
    const value = () => store.getState().circuit.components.find((c) => c.id === 'R3')?.params.resistance
    expect(value()).toBe(30)
    store.getState().undo()
    expect(value()).toBe(20)
    store.getState().undo()
    expect(value()).toBe(10)
    store.getState().undo() // nothing more to undo
    expect(value()).toBe(10)
    store.getState().redo()
    expect(value()).toBe(20)
    store.getState().setParam('R3', 'resistance', 99) // a new edit clears the redo stack
    expect(store.getState().future).toEqual([])
  })

  it('ignores edits that change nothing', () => {
    const store = createEditorStore(seriesParallel)
    store.getState().setParam('R3', 'resistance', 10)
    store.getState().moveComponent('R3', { x: 0, y: 0 })
    expect(store.getState().past).toEqual([])
  })

  it('deletes the selection, and undo brings it back', () => {
    const store = createEditorStore(seriesParallel)
    store.getState().select({ kind: 'component', id: 'R4' })
    store.getState().deleteSelected()
    expect(store.getState().circuit.components.map((c) => c.id)).not.toContain('R4')
    expect(store.getState().selection).toBeNull()
    store.getState().undo()
    expect(store.getState().circuit.components.map((c) => c.id)).toContain('R4')
  })

  it('drops a selection that undo makes invalid', () => {
    const store = createEditorStore(seriesParallel)
    store.getState().placeComponent('resistor', { x: 30, y: 0 })
    expect(store.getState().selection?.id).toBe('R6')
    store.getState().undo()
    expect(store.getState().selection).toBeNull()
  })

  it('rotates the selected component and deletes a selected wire', () => {
    const store = createEditorStore(seriesParallel)
    store.getState().select({ kind: 'component', id: 'R1' })
    store.getState().rotateSelected()
    expect(store.getState().circuit.components.find((c) => c.id === 'R1')?.rotation).toBe(90)
    store.getState().select({ kind: 'wire', id: 'W4' })
    store.getState().deleteSelected()
    expect(store.getState().circuit.wires.map((w) => w.id)).not.toContain('W4')
  })

  it('loads a circuit as an undoable edit and asks for a fit', () => {
    const store = createEditorStore(seriesParallel)
    const fits = store.getState().fitRequest
    store.getState().loadCircuit(wheatstone)
    expect(store.getState().circuit).toBe(wheatstone)
    expect(store.getState().fitRequest).toBe(fits + 1)
    store.getState().undo()
    expect(store.getState().circuit).toBe(seriesParallel)
  })

  it('toggles a highlighted step, and clears it on any edit, undo or tap on empty canvas', () => {
    const store = createEditorStore(seriesParallel)
    const s = () => store.getState()
    s().toggleStep(2)
    expect(s().activeStep).toBe(2)
    s().toggleStep(2)
    expect(s().activeStep).toBeNull()
    s().toggleStep(4)
    s().select({ kind: 'component', id: 'R1' })
    expect(s().activeStep).toBe(4) // selecting a part keeps the highlight
    s().setParam('R3', 'resistance', 12)
    expect(s().activeStep).toBeNull() // the steps changed
    s().toggleStep(1)
    s().undo()
    expect(s().activeStep).toBeNull()
    s().toggleStep(1)
    s().select(null)
    expect(s().activeStep).toBeNull()
  })

  it('switches to practice mode and starts practice again whenever the circuit changes', () => {
    const store = createEditorStore(seriesParallel)
    const s = () => store.getState()
    expect(s().mode).toBe('worked')
    s().setMode('practice')
    s().setPractice({ step: 3, exercise: 0, shown: [1] })
    expect(s().practice.step).toBe(3)
    s().setParam('R3', 'resistance', 22)
    expect(s().practice).toEqual({ step: 0, exercise: 0, shown: [] })
    expect(s().mode).toBe('practice') // the mode stays
    s().setPractice({ step: 2, exercise: 0, shown: [] })
    s().undo()
    expect(s().practice.step).toBe(0)
  })

  it('can open in practice mode, for exercise links', () => {
    expect(createEditorStore(seriesParallel, undefined, 'practice').getState().mode).toBe('practice')
  })

  it('adds a wire', () => {
    const store = createEditorStore(seriesParallel)
    store.getState().addWire([
      { x: 30, y: 0 },
      { x: 34, y: 0 },
    ])
    expect(store.getState().circuit.wires).toHaveLength(5)
  })
})
