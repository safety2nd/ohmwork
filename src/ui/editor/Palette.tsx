import { defaultRegistry } from '../../core'
import { strings } from '../../i18n'
import { useEditor } from '../hooks'
import { SymbolIcon } from '../icons'
import { editorStore } from '../store'

const registry = defaultRegistry

/** Tap a part here, then tap the canvas to place it. Tap it again to cancel. */
export function Palette() {
  const tool = useEditor((s) => s.tool)
  return (
    <nav className="palette" aria-label={strings.editor.palette}>
      {registry.all.map((def) => {
        const active = tool.kind === 'place' && tool.type === def.type
        const name = strings.components[def.type] ?? def.type
        return (
          <button
            key={def.type}
            type="button"
            className={`palette-item${active ? ' active' : ''}`}
            aria-pressed={active}
            onClick={() => editorStore.getState().setTool(active ? { kind: 'select' } : { kind: 'place', type: def.type })}
          >
            <SymbolIcon def={def} />
            <span>{name}</span>
          </button>
        )
      })}
    </nav>
  )
}

/** Shown over the canvas while a part is waiting to be placed. */
export function PlaceHint() {
  const tool = useEditor((s) => s.tool)
  if (tool.kind !== 'place') return null
  const name = strings.components[tool.type] ?? tool.type
  return (
    <div className="place-hint" role="status">
      <span>{strings.editor.placeHint(name)}</span>
      <button type="button" className="text-button" onClick={() => editorStore.getState().setTool({ kind: 'select' })}>
        {strings.editor.cancel}
      </button>
    </div>
  )
}
