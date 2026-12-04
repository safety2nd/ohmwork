/**
 * Where each component's label goes. Each label tries a few spots around its part and takes the
 * one that overlaps the fewest other parts, labels and wires. Pure, so it can be tested.
 */
import { formatSI, type Circuit, type ComponentResult, type Point, type Registry } from '../../core'
import { componentBounds } from './ops'
import type { Bounds } from './viewport'

export type RowKind = 'name' | 'voltage' | 'current'

export interface LabelRow {
  readonly kind: RowKind
  readonly text: string
  /** For the name row: the value shown after the name. */
  readonly value?: string
  /** Baseline position, world units. */
  readonly x: number
  readonly y: number
}

export interface LabelLayout {
  readonly componentId: string
  readonly anchor: 'start' | 'middle' | 'end'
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

/** Rough text width: digits and letters in the UI font are about 0.58 em wide. */
const CHAR_WIDTH = 0.58

interface Block {
  readonly rows: readonly { kind: RowKind; text: string; value?: string }[]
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
  fontSize: number,
  /** Other things to keep clear of, such as the node letters. */
  obstacles: readonly Bounds[] = [],
): Map<string, LabelLayout> {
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
    const resultRows: { kind: RowKind; text: string }[] = []
    if (result) {
      if (def.kind !== 'voltageSource') resultRows.push({ kind: 'voltage', text: formatSI(Math.abs(result.voltage), 'V') })
      if (def.kind !== 'currentSource') resultRows.push({ kind: 'current', text: formatSI(Math.abs(result.current), 'A') })
    }
    const all = [nameRow, ...resultRows]
    const cx = (b.minX + b.maxX) / 2
    const cy = (b.minY + b.maxY) / 2
    const horizontal = b.maxX - b.minX >= b.maxY - b.minY

    const candidates: Block[][] = horizontal
      ? [
          // Name above, results below; everything above; everything below.
          [
            { rows: [nameRow], anchor: 'middle', x: cx, bottom: b.minY - gap },
            ...(resultRows.length ? [{ rows: resultRows, anchor: 'middle' as const, x: cx, top: b.maxY + gap }] : []),
          ],
          [{ rows: all, anchor: 'middle', x: cx, bottom: b.minY - gap }],
          [{ rows: all, anchor: 'middle', x: cx, top: b.maxY + gap }],
        ]
      : [
          // Right of the part; left of the part.
          [{ rows: all, anchor: 'start', x: b.maxX + gap, top: cy - (all.length * line) / 2 }],
          [{ rows: all, anchor: 'end', x: b.minX - gap, top: cy - (all.length * line) / 2 }],
        ]

    let best: { blocks: Block[]; boxes: Bounds[]; cost: number } | null = null
    for (const blocks of candidates) {
      const boxes = blocks.map((block) => blockBox(block, fontSize, line))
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
      return block.rows.map((r, i) => ({ ...r, x: block.x, y: top + i * line + fontSize * 0.85 }))
    })
    layouts.set(c.id, { componentId: c.id, anchor: best.blocks[0].anchor, rows, boxes: best.boxes })
  }
  return layouts
}

function blockBox(block: Block, fontSize: number, line: number): Bounds {
  const width = Math.max(...block.rows.map((r) => r.text.length)) * fontSize * CHAR_WIDTH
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
