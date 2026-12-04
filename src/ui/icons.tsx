import type { ComponentDef } from '../core'

const ICONS = {
  undo: ['M9 14 4 9l5-5', 'M4 9h10.5a5.5 5.5 0 0 1 0 11H11'],
  redo: ['m15 14 5-5-5-5', 'M20 9H9.5a5.5 5.5 0 0 0 0 11H13'],
  fit: ['M8 3H5a2 2 0 0 0-2 2v3', 'M21 8V5a2 2 0 0 0-2-2h-3', 'M3 16v3a2 2 0 0 0 2 2h3', 'M16 21h3a2 2 0 0 0 2-2v-3'],
  rotate: ['M20 12a8 8 0 1 1-2.34-5.66L20 8.5', 'M20 3.5v5h-5'],
  delete: ['M4 7h16', 'M18 7v12a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V7', 'M9 7V4.5h6V7', 'M10 11v6', 'M14 11v6'],
  done: ['M20 6 9 17l-5-5'],
  close: ['M18 6 6 18', 'M6 6l12 12'],
  play: ['M7 4.5v15l12-7.5z'],
  pause: ['M8.5 5v14', 'M15.5 5v14'],
  examples: ['M4 4h6v6H4z', 'M14 4h6v6h-6z', 'M4 14h6v6H4z', 'M14 14h6v6h-6z'],
  share: ['M12 15V3', 'm7 8 5-5 5 5', 'M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6'],
} as const

export type IconName = keyof typeof ICONS

export function Icon({ name }: { name: IconName }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
      {ICONS[name].map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  )
}

/** A component's own schematic symbol, drawn small for the palette. Vertical symbols are turned sideways. */
export function SymbolIcon({ def }: { def: ComponentDef }) {
  const { x, y, width, height } = def.symbol.bounds
  const vertical = height > width
  const pad = 0.3
  // rotate(-90) maps (x, y) to (y, −x).
  const box = vertical
    ? { x: y - pad, y: -(x + width) - pad, w: height + 2 * pad, h: width + 2 * pad }
    : { x: x - pad, y: y - pad, w: width + 2 * pad, h: height + 2 * pad }
  // Square viewBox so every icon has the same size.
  const side = Math.max(box.w, box.h)
  const vb = `${box.x - (side - box.w) / 2} ${box.y - (side - box.h) / 2} ${side} ${side}`
  return (
    <svg className="symbol-icon" viewBox={vb} aria-hidden="true">
      <g transform={vertical ? 'rotate(-90)' : undefined}>
        {def.symbol.strokes.map((d) => (
          <path key={d} d={d} className="symbol-stroke" />
        ))}
        {def.symbol.fills.map((d) => (
          <path key={d} d={d} className="symbol-fill" />
        ))}
      </g>
    </svg>
  )
}
