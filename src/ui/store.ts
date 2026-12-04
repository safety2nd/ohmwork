import { createStore, type StoreApi } from 'zustand/vanilla'
import { defaultRegistry, type Circuit, type Point, type Registry } from '../core'
import { strings } from '../i18n'
import {
  addComponent,
  addWire,
  moveComponent,
  removeComponent,
  removeWire,
  rotateComponent,
  setParam,
} from './editor/ops'
import { DEFAULT_ZOOM, type View } from './editor/viewport'
import { startupCircuit } from './share/location'

export type Selection = { readonly kind: 'component' | 'wire'; readonly id: string } | null

export type Tool = { readonly kind: 'select' } | { readonly kind: 'place'; readonly type: string }

/** Worked steps shown in full, or the student working them out ("Your turn"). */
export type Mode = 'worked' | 'practice'

/**
 * Where the student is in practice mode: the step and the exercise within it being asked, and
 * the steps they chose to have shown rather than answer.
 */
export interface PracticeProgress {
  readonly step: number
  readonly exercise: number
  readonly shown: readonly number[]
  /** Set after a correct answer, so the next question's box takes focus. */
  readonly focus?: boolean
}

export const START: PracticeProgress = { step: 0, exercise: 0, shown: [] }

const HISTORY_LIMIT = 200

export interface EditorState {
  readonly circuit: Circuit
  /** Earlier circuits, oldest first. */
  readonly past: readonly Circuit[]
  /** Circuits undone, most recently undone last. */
  readonly future: readonly Circuit[]
  readonly selection: Selection
  readonly tool: Tool
  readonly view: View
  /** Component whose value box should take focus (set by a tap, cleared once focused). */
  readonly focusTarget: string | null
  /** Bumped when the view should be fitted to the circuit (e.g. after loading one). */
  readonly fitRequest: number
  /** The worked step whose parts are highlighted on the canvas. */
  readonly activeStep: number | null
  /** Whether the current animation is running. */
  readonly playing: boolean
  /** A short message shown over the canvas for a moment. */
  readonly toast: { readonly id: number; readonly message: string } | null
  readonly mode: Mode
  readonly practice: PracticeProgress

  /** Replace the circuit, recording the old one for undo. */
  commit(next: Circuit, selection?: Selection): void
  undo(): void
  redo(): void
  select(selection: Selection, focus?: boolean): void
  consumeFocus(): void
  setTool(tool: Tool): void
  setView(view: View): void
  requestFit(): void
  /** Highlight a step's parts; the same step again (or null) clears it. */
  toggleStep(index: number | null): void
  togglePlaying(): void
  showToast(message: string): void
  hideToast(id: number): void
  setMode(mode: Mode): void
  setPractice(progress: PracticeProgress): void
  loadCircuit(circuit: Circuit): void

  placeComponent(type: string, position: Point): void
  moveComponent(id: string, delta: Point): void
  rotateSelected(): void
  deleteSelected(): void
  setParam(id: string, key: string, value: number): void
  addWire(points: readonly Point[]): void
}

export type EditorStore = StoreApi<EditorState>

export function createEditorStore(
  initial: Circuit,
  registry: Registry = defaultRegistry,
  initialMode: Mode = 'worked',
): EditorStore {
  return createStore<EditorState>()((set, get) => ({
    circuit: initial,
    past: [],
    future: [],
    selection: null,
    tool: { kind: 'select' },
    view: { x: 0, y: 0, zoom: DEFAULT_ZOOM },
    focusTarget: null,
    fitRequest: 1,
    activeStep: null,
    playing: !prefersReducedMotion(),
    toast: null,
    mode: initialMode,
    practice: START,

    commit(next, selection) {
      const { circuit, past } = get()
      if (next === circuit) return
      set({
        circuit: next,
        past: [...past, circuit].slice(-HISTORY_LIMIT),
        future: [],
        selection: selection === undefined ? validSelection(get().selection, next) : selection,
        activeStep: null,
        practice: START,
      })
    },

    undo() {
      const { past, circuit, future, selection } = get()
      const previous = past[past.length - 1]
      if (!previous) return
      set({
        circuit: previous,
        past: past.slice(0, -1),
        future: [...future, circuit],
        selection: validSelection(selection, previous),
        activeStep: null,
        practice: START,
      })
    },

    redo() {
      const { past, circuit, future, selection } = get()
      const next = future[future.length - 1]
      if (!next) return
      set({
        circuit: next,
        past: [...past, circuit],
        future: future.slice(0, -1),
        selection: validSelection(selection, next),
        activeStep: null,
        practice: START,
      })
    },

    select(selection, focus = false) {
      set({
        selection,
        focusTarget: focus && selection?.kind === 'component' ? selection.id : null,
        // Tapping empty canvas clears the step highlight as well as the selection.
        activeStep: selection ? get().activeStep : null,
      })
    },

    consumeFocus() {
      set({ focusTarget: null })
    },

    setTool(tool) {
      set({ tool, selection: tool.kind === 'place' ? null : get().selection })
    },

    setView(view) {
      set({ view })
    },

    requestFit() {
      set((s) => ({ fitRequest: s.fitRequest + 1 }))
    },

    togglePlaying() {
      set((s) => ({ playing: !s.playing }))
    },

    showToast(message) {
      set((s) => ({ toast: { id: (s.toast?.id ?? 0) + 1, message } }))
    },

    hideToast(id) {
      if (get().toast?.id === id) set({ toast: null })
    },

    setMode(mode) {
      set({ mode, activeStep: null })
    },

    setPractice(progress) {
      set({ practice: progress, activeStep: null })
    },

    toggleStep(index) {
      set((s) => ({ activeStep: index === null || s.activeStep === index ? null : index }))
    },

    loadCircuit(circuit) {
      get().commit(circuit, null)
      get().requestFit()
    },

    placeComponent(type, position) {
      const def = registry.get(type)
      if (!def) return
      const { circuit, id } = addComponent(get().circuit, def, position)
      get().commit(circuit, { kind: 'component', id })
      set({ tool: { kind: 'select' } })
    },

    moveComponent(id, delta) {
      get().commit(moveComponent(get().circuit, registry, id, delta))
    },

    rotateSelected() {
      const { selection, circuit } = get()
      if (selection?.kind === 'component') get().commit(rotateComponent(circuit, selection.id))
    },

    deleteSelected() {
      const { selection, circuit } = get()
      if (!selection) return
      const next = selection.kind === 'component' ? removeComponent(circuit, selection.id) : removeWire(circuit, selection.id)
      get().commit(next, null)
    },

    setParam(id, key, value) {
      get().commit(setParam(get().circuit, id, key, value))
    },

    addWire(points) {
      const result = addWire(get().circuit, points)
      if (result) get().commit(result.circuit)
    },
  }))
}

/** People who ask their device for less motion get the animation paused to start with. */
function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false)
}

/** Keep a selection only while what it points at still exists. */
function validSelection(selection: Selection, circuit: Circuit): Selection {
  if (!selection) return null
  const exists =
    selection.kind === 'component'
      ? circuit.components.some((c) => c.id === selection.id)
      : circuit.wires.some((w) => w.id === selection.id)
  return exists ? selection : null
}

/** The app's store. It opens with the circuit in the link, or else test circuit 1. */
const startup = startupCircuit()
export const editorStore = createEditorStore(startup.circuit, defaultRegistry, startup.practice ? 'practice' : 'worked')
if (startup.linkProblem) editorStore.getState().showToast(strings.share.badLink)
