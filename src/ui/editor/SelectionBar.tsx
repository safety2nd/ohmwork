import { useLayoutEffect, useRef, useState } from 'react'
import { defaultRegistry, formatForInput, formatSI, parseValue, type ParamDef } from '../../core'
import { strings } from '../../i18n'
import { useEditor } from '../hooks'
import { Icon } from '../icons'
import { editorStore } from '../store'

const registry = defaultRegistry

/** The bar over the top of the canvas for whatever is selected: its value, rotate, delete. */
export function SelectionBar() {
  const selection = useEditor((s) => s.selection)
  const circuit = useEditor((s) => s.circuit)
  if (!selection) return null
  const { rotateSelected, deleteSelected, select } = editorStore.getState()

  const component = selection.kind === 'component' ? circuit.components.find((c) => c.id === selection.id) : undefined
  const def = component ? registry.get(component.type) : undefined
  const typeName = def ? (strings.components[def.type] ?? def.type) : strings.editor.wire

  return (
    <div className="selection-bar" role="group" aria-label={`${typeName} ${selection.id}`}>
      <span className="selection-name" title={typeName}>
        {selection.id}
      </span>
      {component &&
        def?.params.map((param) => (
          <ValueField
            key={`${component.id}:${param.key}`}
            componentId={component.id}
            param={param}
            value={component.params[param.key] ?? param.defaultValue}
          />
        ))}
      <span className="spacer" />
      {component && (
        <button type="button" className="icon-button" onClick={rotateSelected} aria-label={strings.editor.rotate} title={strings.editor.rotate}>
          <Icon name="rotate" />
        </button>
      )}
      <button type="button" className="icon-button" onClick={deleteSelected} aria-label={strings.editor.delete} title={strings.editor.delete}>
        <Icon name="delete" />
      </button>
      <button type="button" className="icon-button" onClick={() => select(null)} aria-label={strings.editor.done} title={strings.editor.done}>
        <Icon name="done" />
      </button>
    </div>
  )
}

interface ValueFieldProps {
  readonly componentId: string
  readonly param: ParamDef
  readonly value: number
}

/** Accepts the way students type values: 4.7k, 10m, 1M. Applies on Enter or when it loses focus. */
function ValueField({ componentId, param, value }: ValueFieldProps) {
  const [text, setText] = useState(() => formatForInput(value))
  const [error, setError] = useState<string | null>(null)
  const [shownValue, setShownValue] = useState(value)
  const inputRef = useRef<HTMLInputElement>(null)
  const focusTarget = useEditor((s) => s.focusTarget)

  // When the value changes from outside (undo, redo), show the new one.
  if (value !== shownValue) {
    setShownValue(value)
    setText(formatForInput(value))
    setError(null)
  }

  // Layout effect: focus inside the tap's event handling, so phones open the keyboard.
  useLayoutEffect(() => {
    if (focusTarget !== componentId) return
    inputRef.current?.focus()
    inputRef.current?.select()
    editorStore.getState().consumeFocus()
  }, [focusTarget, componentId])

  const apply = (): boolean => {
    const parsed = parseValue(text, param.unit)
    if (parsed === null) {
      setError(strings.editor.invalidNumber)
      return false
    }
    if (parsed < param.min || parsed > param.max) {
      setError(strings.editor.outOfRange(formatSI(param.min, param.unit), formatSI(param.max, param.unit)))
      return false
    }
    setError(null)
    setText(formatForInput(parsed))
    if (parsed !== value) editorStore.getState().setParam(componentId, param.key, parsed)
    return true
  }

  const label = strings.params[param.key] ?? param.key
  return (
    <label className={`value-field${error ? ' invalid' : ''}`}>
      <span className="visually-hidden">{label}</span>
      <input
        ref={inputRef}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={apply}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            if (apply()) e.currentTarget.blur()
          } else if (e.key === 'Escape') {
            setText(formatForInput(value))
            setError(null)
            e.currentTarget.blur()
          }
        }}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${componentId}-${param.key}-error` : undefined}
        title={strings.editor.valueHint}
        inputMode="text"
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
        spellCheck={false}
        enterKeyHint="done"
      />
      <span className="unit">{param.unit}</span>
      {error && (
        <span className="value-error" id={`${componentId}-${param.key}-error`} role="alert">
          {error}
        </span>
      )}
    </label>
  )
}
