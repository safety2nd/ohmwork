import type { Point } from '../../core'

/** Screen position of the world origin (px) and the size of one grid unit on screen (px). */
export interface View {
  readonly x: number
  readonly y: number
  readonly zoom: number
}

export interface Bounds {
  readonly minX: number
  readonly minY: number
  readonly maxX: number
  readonly maxY: number
}

export interface Size {
  readonly width: number
  readonly height: number
}

export const MIN_ZOOM = 8
export const MAX_ZOOM = 120
export const DEFAULT_ZOOM = 28

export function worldToScreen(p: Point, view: View): Point {
  return { x: p.x * view.zoom + view.x, y: p.y * view.zoom + view.y }
}

export function screenToWorld(p: Point, view: View): Point {
  return { x: (p.x - view.x) / view.zoom, y: (p.y - view.y) / view.zoom }
}

export function clampZoom(zoom: number): number {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom))
}

/** Zoom by `factor`, keeping the world point under `screen` where it is. */
export function zoomAround(view: View, screen: Point, factor: number): View {
  const zoom = clampZoom(view.zoom * factor)
  const world = screenToWorld(screen, view)
  return { zoom, x: screen.x - world.x * zoom, y: screen.y - world.y * zoom }
}

/** The view that shows `bounds` centred in `size`, leaving `padding` px around it. */
export function fitBounds(bounds: Bounds, size: Size, padding: number): View {
  const width = Math.max(1, bounds.maxX - bounds.minX)
  const height = Math.max(1, bounds.maxY - bounds.minY)
  const zoom = clampZoom(
    Math.min((size.width - 2 * padding) / width, (size.height - 2 * padding) / height, DEFAULT_ZOOM * 1.5),
  )
  const cx = (bounds.minX + bounds.maxX) / 2
  const cy = (bounds.minY + bounds.maxY) / 2
  return { zoom, x: size.width / 2 - cx * zoom, y: size.height / 2 - cy * zoom }
}

export function snapToGrid(p: Point): Point {
  return { x: Math.round(p.x) || 0, y: Math.round(p.y) || 0 }
}

export function unionBounds(a: Bounds | null, b: Bounds): Bounds {
  if (!a) return b
  return {
    minX: Math.min(a.minX, b.minX),
    minY: Math.min(a.minY, b.minY),
    maxX: Math.max(a.maxX, b.maxX),
    maxY: Math.max(a.maxY, b.maxY),
  }
}
