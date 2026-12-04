/**
 * Where each component's label goes. Each label tries a few spots around its part and takes the
 * one that overlaps the fewest other parts, labels and wires. Pure, so it can be tested.
 */
import { formatSI, type Circuit, type ComponentResult, type Point, type Registry } from '../../core'
import { componentBounds } from './ops'
import { estimateTextEm } from './measure'
import type { Bounds } from './viewport'

export type RowKind = 'name' | 'voltage' | 'current'

export interface LabelRow {
  readonly kind: RowKind
  readonly text: string
  /** For the name row: the value shown after the name. */
  readonly value?: string
  /** For the current row: the branch colour. */
  readonly color?: string
  /** Baseline position, world units, and how the text lines up on it. */
  readonly x: number
  readonly y: number
  readonly anchor: 'start' | 'middle' | 'end'
}

export interface LabelLayout {
  readonly componentId: string
  readonly rows: readonly LabelRow[]
  readonly boxes: readonly Bounds[]
}

/** Label size in world units at normal zoom. */
export const LABEL_SIZE = 0.5
/** Labels never get smaller than this on screen (px), however far out the view is zoomed. */
export const MIN_LABEL_PX = 11

/** Label font size (world units) at a given zoom (px per grid unit). */
export function labelFontSize(zoom: number): number {
  return Math.max(LABEL_SIZE, MIN_LABEL_PX / zoom)
}

export interface LabelOptions {
  /** Font size in world units. */
  readonly fontSize: number
  /** Other things to keep clear of, such as the node letters. */
  readonly obstacles?: readonly Bounds[]
  /** Per component: an arrow for the current's direction and its branch colour. */
  readonly currentStyle?: ReadonlyMap<string, { arrow: string; color: string }>
  /** Width of a piece of text in em. Defaults to an estimate; the canvas measures real text. */
  readonly measure?: (text: string) => number
}

interface Block {
  readonly rows: readonly { kind: RowKind; text: string; value?: string; color?: string }[]
  readonly anchor: 'start' | 'middle' | 'end'
  readonly x: number
  /** Top of the block (when `top` is set) or bottom of the block (when `bottom` is set), world units. */
  readonly top?: number
  readonly bottom?: number
}

export function layoutLabels(
  circuit: Circuit,
  registry: Registry,
  results: Readonly<Record<string, ComponentResult>> | null,
  options: LabelOptions,
): Map<string, LabelLayout> {
  const { fontSize, obstacles = [], currentStyle = new Map(), measure = estimateTextEm } = options
  const parts = circuit.components.flatMap((c) => {
    const def = registry.get(c.type)
    return def ? [{ c, def, bounds: componentBounds(c, def) }] : []
  })
  const segments = circuit.wires.flatMap((w) => w.points.slice(1).map((p, i) => [w.points[i], p] as const))
  const placed: Bounds[] = []
  const layouts = new Map<string, LabelLayout>()
  const line = fontSize * 1.2
  const gap = fontSize * 0.4

  for (const { c, def, bounds: b } of parts) {
    if (def.kind === 'ground') continue
    const param = def.params[0]
    const nameText = param ? `${c.id} ${formatSI(c.params[param.key] ?? param.defaultValue, param.unit)}` : c.id
    const nameRow = { kind: 'name' as const, text: nameText, value: param ? formatSI(c.params[param.key] ?? param.defaultValue, param.unit) : undefined }
    const result = results?.[c.id]
    const resultRows: { kind: RowKind; text: string; color?: string }[] = []
    if (result) {
      if (def.kind !== 'voltageSource') resultRows.push({ kind: 'voltage', text: formatSI(Math.abs(result.voltage), 'V') })
      if (def.kind !== 'currentSource') {
        const style = currentStyle.get(c.id)
        const amps = formatSI(Math.abs(result.current), 'A')
        resultRows.push({ kind: 'current', text: style?.arrow ? `${amps} ${style.arrow}` : amps, color: style?.color })
      }
    }
    const all = [nameRow, ...resultRows]
    const cx = (b.minX + b.maxX) / 2
    const cy = (b.minY + b.maxY) / 2
    const horizontal = b.maxX - b.minX >= b.maxY - b.minY

    // Spots to try, best first. Text over a wire costs a little (the halo keeps it readable);
    // text over a part, a node letter or another label costs a lot.
    const nameAbove: Block = { rows: [nameRow], anchor: 'middle', x: cx, bottom: b.minY - gap }
    const beside = (rows: Block['rows'], side: 'right' | 'left'): Block => ({
      rows,
      anchor: side === 'right' ? 'start' : 'end',
      x: side === 'right' ? b.maxX + gap : b.minX - gap,
      top: cy - (rows.length * line) / 2,
    })
    const withResults = (first: Block, rest: Block): Block[] => (resultRows.length ? [first, rest] : [first])
    const candidates: Block[][] = horizontal
      ? [
          withResults(nameAbove, { rows: resultRows, anchor: 'middle', x: cx, top: b.maxY + gap }),
          [{ rows: all, anchor: 'middle', x: cx, bottom: b.minY - gap }],
          [{ rows: all, anchor: 'middle', x: cx, top: b.maxY + gap }],
          withResults(nameAbove, beside(resultRows, 'right')),
          withResults(nameAbove, beside(resultRows, 'left')),
          [beside(all, 'right')],
          [beside(all, 'left')],
        ]
      : [
          [beside(all, 'right')],
          [beside(all, 'left')],
          [{ rows: all, anchor: 'middle', x: cx, bottom: b.minY - gap }],
          [{ rows: all, anchor: 'middle', x: cx, top: b.maxY + gap }],
        ]

    let best: { blocks: Block[]; boxes: Bounds[]; cost: number } | null = null
    for (const blocks of candidates) {
      const boxes = blocks.map((block) => blockBox(block, fontSize, line, measure))
      let cost = 0
      for (const box of boxes) {
        for (const other of parts) if (other.c !== c && overlaps(box, other.bounds)) cost += 10
        for (const label of placed) if (overlaps(box, label)) cost += 10
        for (const other of obstacles) if (overlaps(box, other)) cost += 10
        for (const [p, q] of segments) if (segmentCrossesBox(p, q, box)) cost += 1
      }
      if (!best || cost < best.cost) best = { blocks, boxes, cost }
      if (cost === 0) break
    }
    if (!best) continue
    placed.push(...best.boxes)
    const rows: LabelRow[] = best.blocks.flatMap((block) => {
      const top = block.top ?? (block.bottom as number) - block.rows.length * line
      return block.rows.map((r, i) => ({ ...r, x: block.x, y: top + i * line + fontSize * 0.85, anchor: block.anchor }))
    })
    layouts.set(c.id, { componentId: c.id, rows, boxes: best.boxes })
  }
  return layouts
}

function blockBox(block: Block, fontSize: number, line: number, measure: (text: string) => number): Bounds {
  // Plus a little for the dark halo drawn round the text.
  const width = (Math.max(...block.rows.map((r) => measure(r.text))) + 0.3) * fontSize
  const height = block.rows.length * line
  const top = block.top ?? (block.bottom as number) - height
  const left = block.anchor === 'start' ? block.x : block.anchor === 'end' ? block.x - width : block.x - width / 2
  return { minX: left, minY: top, maxX: left + width, maxY: top + height }
}

export function overlaps(a: Bounds, b: Bounds): boolean {
  return a.minX < b.maxX && b.minX < a.maxX && a.minY < b.maxY && b.minY < a.maxY
}

/** Does segment pq pass through the box? (Liang–Barsky clipping.) */
export function segmentCrossesBox(p: Point, q: Point, box: Bounds): boolean {
  let t0 = 0
  let t1 = 1
  const dx = q.x - p.x
  const dy = q.y - p.y
  const edges: [number, number][] = [
    [-dx, p.x - box.minX],
    [dx, box.maxX - p.x],
    [-dy, p.y - box.minY],
    [dy, box.maxY - p.y],
  ]
  for (const [pp, qq] of edges) {
    if (pp === 0) {
      if (qq < 0) return false
    } else {
      const t = qq / pp
      if (pp < 0) t0 = Math.max(t0, t)
      else t1 = Math.min(t1, t)
      if (t0 > t1) return false
    }
  }
  return true
}
