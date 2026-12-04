import { strings } from '../../i18n'
import { useEditor } from '../hooks'
import { Icon } from '../icons'
import { editorStore } from '../store'

/** Play or pause the current animation. Shown while the circuit is solved. */
export function FlowToggle({ visible }: { visible: boolean }) {
  const playing = useEditor((s) => s.playing)
  if (!visible) return null
  const label = playing ? strings.editor.pause : strings.editor.play
  return (
    <button
      type="button"
      className="icon-button flow-toggle"
      onClick={() => editorStore.getState().togglePlaying()}
      aria-label={label}
      aria-pressed={playing}
      title={label}
    >
      <Icon name={playing ? 'pause' : 'play'} />
    </button>
  )
}
