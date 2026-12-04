import { useEffect, useRef, useState } from 'react'
import { strings } from '../i18n'
import { Icon } from './icons'
import { shareCurrentCircuit } from './share/useLinkSync'

/** Share the circuit as it is, or as an exercise that opens with the working hidden. */
export function ShareMenu() {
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

  const share = (asExercise: boolean) => {
    setOpen(false)
    void shareCurrentCircuit(asExercise)
  }

  return (
    <div className="menu" ref={root}>
      <button
        type="button"
        className="icon-button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={strings.editor.share}
        title={strings.editor.share}
        onClick={() => setOpen((o) => !o)}
      >
        <Icon name="share" />
      </button>
      {open && (
        <div className="menu-list" role="menu" aria-label={strings.editor.share}>
          <button type="button" role="menuitem" onClick={() => share(false)}>
            {strings.editor.shareCircuit}
          </button>
          <button type="button" role="menuitem" onClick={() => share(true)}>
            {strings.editor.shareExercise}
          </button>
        </div>
      )}
    </div>
  )
}
