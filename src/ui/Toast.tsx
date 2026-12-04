import { useEffect } from 'react'
import { useEditor } from './hooks'
import { editorStore } from './store'

/** A short message over the bottom of the canvas, gone after a few seconds. */
export function Toast() {
  const toast = useEditor((s) => s.toast)
  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => editorStore.getState().hideToast(toast.id), 4000)
    return () => clearTimeout(timer)
  }, [toast])
  return (
    <div className="toast-area" role="status" aria-live="polite">
      {toast && (
        <div key={toast.id} className="toast">
          {toast.message}
        </div>
      )}
    </div>
  )
}

/** Shown on an empty canvas: how to start. */
export function EmptyHint({ visible, text }: { visible: boolean; text: string }) {
  if (!visible) return null
  return <p className="empty-hint">{text}</p>
}
