import { useEffect } from 'react'
import { zoomAround } from './editor/viewport'
import { editorStore } from './store'

/**
 * Desktop shortcuts: Delete/Backspace, R to rotate, Escape, Ctrl/⌘+Z and Ctrl/⌘+Shift+Z
 * (or Ctrl+Y), + and − to zoom, F to fit. Ignored while typing in a field.
 */
export function useKeyboardShortcuts(): void {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      if (target && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))) return
      const store = editorStore.getState()
      const mod = e.ctrlKey || e.metaKey
      const key = e.key.toLowerCase()

      if (mod && key === 'z') {
        e.preventDefault()
        if (e.shiftKey) store.redo()
        else store.undo()
      } else if (mod && key === 'y') {
        e.preventDefault()
        store.redo()
      } else if (mod) {
        return
      } else if (key === 'delete' || key === 'backspace') {
        if (store.selection) {
          e.preventDefault()
          store.deleteSelected()
        }
      } else if (key === 'r') {
        store.rotateSelected()
      } else if (key === 'escape') {
        store.setTool({ kind: 'select' })
        store.select(null)
      } else if (key === 'f') {
        store.requestFit()
      } else if (key === '+' || key === '=' || key === '-') {
        const svg = document.querySelector('svg.canvas')
        if (!svg) return
        const rect = svg.getBoundingClientRect()
        const centre = { x: rect.width / 2, y: rect.height / 2 }
        store.setView(zoomAround(store.view, centre, key === '-' ? 1 / 1.25 : 1.25))
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])
}
