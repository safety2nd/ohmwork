import { useMemo } from 'react'
import { useStore } from 'zustand'
import { analyzeCircuit, type Analysis } from '../core'
import { editorStore, type EditorState } from './store'

export function useEditor<T>(selector: (state: EditorState) => T): T {
  return useStore(editorStore, selector)
}

/** The live solution: recomputed whenever the circuit changes. */
export function useAnalysis(): Analysis {
  const circuit = useEditor((s) => s.circuit)
  return useMemo(() => analyzeCircuit(circuit), [circuit])
}
