/**
 * Text widths for label layout, measured with the browser's own font (fonts differ between
 * phones and computers, so a fixed estimate is always wrong somewhere). Results are in em and
 * cached per string. Outside a browser (unit tests) it falls back to an estimate.
 */
const cache = new Map<string, number>()
let context: CanvasRenderingContext2D | null | undefined

/** Fallback: characters in the UI font average about 0.66 em once units and arrows are included. */
export function estimateTextEm(text: string): number {
  return text.length * 0.66
}

export function measureTextEm(text: string): number {
  const cached = cache.get(text)
  if (cached !== undefined) return cached
  if (context === undefined) {
    context = typeof document === 'undefined' ? null : document.createElement('canvas').getContext('2d')
    if (context) context.font = `100px ${getComputedStyle(document.body).fontFamily}`
  }
  // A little extra for the tabular digits the labels use.
  const width = context ? (context.measureText(text).width / 100) * 1.04 : estimateTextEm(text)
  cache.set(text, width)
  return width
}
