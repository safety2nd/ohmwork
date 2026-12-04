import { strings } from '../i18n'
import { useEditor } from './hooks'
import { ExamplesMenu } from './ExamplesMenu'
import { Icon, type IconName } from './icons'
import { shareCurrentCircuit } from './share/useLinkSync'
import { editorStore } from './store'

/** Undo, redo, fit, examples and share, in the top bar. */
export function Toolbar() {
  const canUndo = useEditor((s) => s.past.length > 0)
  const canRedo = useEditor((s) => s.future.length > 0)
  const { undo, redo, requestFit } = editorStore.getState()
  return (
    <div className="toolbar">
      <ToolButton icon="undo" label={strings.editor.undo} onClick={undo} disabled={!canUndo} />
      <ToolButton icon="redo" label={strings.editor.redo} onClick={redo} disabled={!canRedo} />
      <ToolButton icon="fit" label={strings.editor.fit} onClick={requestFit} />
      <ExamplesMenu />
      <ToolButton icon="share" label={strings.editor.share} onClick={() => void shareCurrentCircuit()} />
    </div>
  )
}

function ToolButton({ icon, label, onClick, disabled }: { icon: IconName; label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" className="icon-button" onClick={onClick} disabled={disabled} aria-label={label} title={label}>
      <Icon name={icon} />
    </button>
  )
}
