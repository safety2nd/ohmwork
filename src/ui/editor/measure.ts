/**
 * Text widths for label layout, measured with the browser's own font and the labels' tabular
 * figures, at the size the label is actually drawn (fonts differ between devices, and at 11 px
 * many browsers round each character to whole pixels, so widths don't scale linearly). Results
 * are in em, cached per string and size. Outside a browser (unit tests) it falls back to an
 * estimate.
 */
const cache = new Map<string, number>()
let probe: SVGTextElement | null | undefined

/** Fallback: characters in the UI font average about 0.66 em once units and arrows are included. */
export function estimateTextEm(text: string, _px?: number): number {
  return text.length * 0.66
}

function textProbe(): SVGTextElement | null {
  if (probe !== undefined) return probe
  if (typeof document === 'undefined') return (probe = null)
  const ns = 'http://www.w3.org/2000/svg'
  const svg = document.createElementNS(ns, 'svg')
  svg.setAttribute('aria-hidden', 'true')
  svg.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden;visibility:hidden'
  const text = document.createElementNS(ns, 'text')
  text.style.fontVariantNumeric = 'tabular-nums'
  svg.appendChild(text)
  document.body.appendChild(svg)
  return (probe = text)
}

export function measureTextEm(text: string, px = 100): number {
  const size = Math.max(1, Math.round(px))
  const key = `${size}|${text}`
  const cached = cache.get(key)
  if (cached !== undefined) return cached
  const el = textProbe()
  let width = estimateTextEm(text)
  if (el) {
    el.setAttribute('font-size', String(size))
    el.textContent = text
    width = el.getComputedTextLength() / size
  }
  cache.set(key, width)
  return width
}
