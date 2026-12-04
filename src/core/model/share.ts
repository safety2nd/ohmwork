/**
 * A circuit as a short, URL-safe string for share links:
 *
 *   v1~<parts>~<wires>
 *   part:  id,prefix,x,y,quarterTurns[,value…]     e.g. R3,R,9,2,1,10
 *   wire:  id,x1,y1,x2,y2[,…]                       e.g. W2,6,0,19,0
 *
 * Parts and wires are separated by ';'. The type is written as its registry prefix (R, V, I,
 * GND), so new component types need no change here; values follow the registry's parameter
 * order. Only characters that survive copying a URL are used ('|' would not).
 */
import { defaultRegistry } from './components'
import type { Registry } from './registry'
import type { Circuit, ComponentInstance, Rotation, Wire } from './types'

const VERSION = 'v1'
/** Prefix marking a part whose type this version doesn't know (it is kept and reported). */
const UNKNOWN = '?'
const LIMITS = { parts: 1000, wires: 2000, points: 1000, coordinate: 100_000 }
const ID = /^[A-Za-z][A-Za-z0-9_]{0,15}$/

export function encodeCircuit(circuit: Circuit, registry: Registry = defaultRegistry): string {
  const parts = circuit.components.map((c) => {
    const def = registry.get(c.type)
    const code = def ? def.prefix : c.type.startsWith(UNKNOWN) ? c.type.slice(UNKNOWN.length) : c.type
    const values = def ? def.params.map((p) => String(c.params[p.key] ?? p.defaultValue)) : []
    return [c.id, code, c.position.x, c.position.y, c.rotation / 90, ...values].join(',')
  })
  const wires = circuit.wires.map((w) => [w.id, ...w.points.flatMap((p) => [p.x, p.y])].join(','))
  return [VERSION, parts.join(';'), wires.join(';')].join('~')
}

/** Read a share string back. Null when it isn't a valid circuit (wrong version, bad numbers, …). */
export function decodeCircuit(text: string, registry: Registry = defaultRegistry): Circuit | null {
  const sections = text.split('~')
  if (sections.length !== 3 || sections[0] !== VERSION) return null
  const [, partsText, wiresText] = sections
  const partTokens = partsText ? partsText.split(';') : []
  const wireTokens = wiresText ? wiresText.split(';') : []
  if (partTokens.length > LIMITS.parts || wireTokens.length > LIMITS.wires) return null

  const ids = new Set<string>()
  const freshId = (id: string | undefined): id is string => {
    if (!id || !ID.test(id) || ids.has(id)) return false
    ids.add(id)
    return true
  }

  const components: ComponentInstance[] = []
  for (const token of partTokens) {
    const [id, code, xs, ys, turns, ...values] = token.split(',')
    if (!freshId(id) || !code) return null
    const x = coordinate(xs)
    const y = coordinate(ys)
    const quarter = coordinate(turns)
    if (x === null || y === null || quarter === null || quarter < 0 || quarter > 3) return null
    const def = registry.all.find((d) => d.prefix === code)
    const params: Record<string, number> = {}
    if (def) {
      for (const [i, p] of def.params.entries()) {
        if (values[i] === undefined || values[i] === '') {
          params[p.key] = p.defaultValue
          continue
        }
        const value = Number(values[i])
        if (!Number.isFinite(value)) return null
        params[p.key] = value
      }
    }
    components.push({
      id,
      type: def ? def.type : `${UNKNOWN}${code}`,
      params,
      position: { x, y },
      rotation: (quarter * 90) as Rotation,
    })
  }

  const wires: Wire[] = []
  for (const token of wireTokens) {
    const [id, ...coords] = token.split(',')
    if (!freshId(id) || coords.length < 4 || coords.length % 2 !== 0 || coords.length / 2 > LIMITS.points) return null
    const numbers = coords.map(coordinate)
    if (numbers.some((n) => n === null)) return null
    const points = []
    for (let i = 0; i < numbers.length; i += 2) points.push({ x: numbers[i] as number, y: numbers[i + 1] as number })
    wires.push({ id, points })
  }
  return { components, wires }
}

/** Whole grid units only, within a sane range. */
function coordinate(text: string | undefined): number | null {
  if (text === undefined || !/^-?\d+$/.test(text)) return null
  const n = Number(text)
  return Math.abs(n) <= LIMITS.coordinate ? n : null
}
