import { memo } from 'react'
import type { ComponentDef, ComponentInstance } from '../../core'
import type { LabelLayout } from './labels'

interface Props {
  readonly component: ComponentInstance
  readonly def: ComponentDef
  readonly selected: boolean
  readonly faulty: boolean
  /** While a worked step is highlighted: 'lit' for its parts, 'dim' for the rest. */
  readonly emphasis: '' | 'lit' | 'dim'
}

/** A component's symbol, placed and rotated. */
export const ComponentSymbol = memo(function ComponentSymbol({ component, def, selected, faulty, emphasis }: Props) {
  const { position, rotation } = component
  const state = selected ? 'selected' : faulty ? 'faulty' : ''
  return (
    <g
      className={`part ${state} ${emphasis}`}
      transform={`translate(${position.x} ${position.y}) rotate(${rotation})`}
      data-id={component.id}
    >
      {def.symbol.strokes.map((d) => (
        <path key={d} d={d} className="symbol-stroke" />
      ))}
      {def.symbol.fills.map((d) => (
        <path key={d} d={d} className="symbol-fill" />
      ))}
    </g>
  )
})

interface LabelProps {
  readonly layout: LabelLayout
  /** Font size in world units. */
  readonly fontSize: number
  /** Pixels per world unit. Labels are drawn unscaled, at real pixel sizes, so text metrics are exact. */
  readonly zoom: number
  readonly emphasis: '' | 'lit' | 'dim'
}

/** A component's name and value, plus its voltage and current once solved, where layoutLabels put them. */
export const ComponentLabel = memo(function ComponentLabel({ layout, fontSize, zoom, emphasis }: LabelProps) {
  const px = fontSize * zoom
  return (
    <g className={`label ${emphasis}`} data-label={layout.componentId} fontSize={px} strokeWidth={px * 0.35}>
      {layout.rows.map((row) =>
        row.kind === 'name' ? (
          <text key={row.kind} x={row.x * zoom} y={row.y * zoom} textAnchor={row.anchor}>
            <tspan className="label-name">{layout.componentId}</tspan>
            {row.value && <tspan className="label-value"> {row.value}</tspan>}
          </text>
        ) : (
          <text
            key={row.kind}
            x={row.x * zoom}
            y={row.y * zoom}
            textAnchor={row.anchor}
            className={`label-${row.kind}`}
            style={row.color ? { fill: row.color } : undefined}
          >
            {row.text}
          </text>
        ),
      )}
    </g>
  )
})
