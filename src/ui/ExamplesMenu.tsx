import { useEffect, useRef, useState } from 'react'
import { examples, type Circuit } from '../core'
import { strings } from '../i18n'
import { Icon } from './icons'
import { editorStore } from './store'

const EMPTY: Circuit = { components: [], wires: [] }

/** Load a built-in example (the three test circuits) or start from an empty canvas. Undoable. */
export function ExamplesMenu() {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onPointerDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  const load = (circuit: Circuit) => {
    editorStore.getState().loadCircuit(circuit)
    setOpen(false)
  }

  return (
    <div className="menu" ref={root}>
      <button
        type="button"
        className="icon-button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={strings.editor.examples}
        title={strings.editor.examples}
        onClick={() => setOpen((o) => !o)}
      >
        <Icon name="examples" />
      </button>
      {open && (
        <div className="menu-list" role="menu" aria-label={strings.editor.examples}>
          {examples.map((e) => (
            <button key={e.key} type="button" role="menuitem" onClick={() => load(e.circuit)}>
              {strings.examples[e.key]}
            </button>
          ))}
          <button type="button" role="menuitem" onClick={() => load(EMPTY)}>
            {strings.editor.emptyCanvas}
          </button>
        </div>
      )}
    </div>
  )
}
