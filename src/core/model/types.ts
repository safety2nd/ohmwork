/**
 * Circuit data model. This is what the editor stores and what share links encode.
 * Everything else (nodes, branches, results) is derived from it.
 *
 * Coordinates are in grid units: one unit is one grid cell, and the editor snaps
 * component positions and wire points to whole units.
 */

export interface Point {
  readonly x: number
  readonly y: number
}

/** Clockwise rotation in degrees, in screen coordinates (y grows downwards). */
export type Rotation = 0 | 90 | 180 | 270

export type Params = Readonly<Record<string, number>>

export interface ComponentInstance {
  /** Unique id, also used as the designator shown to the student (R1, V1, I1, GND1). */
  readonly id: string
  /** Key into the component registry, e.g. 'resistor'. */
  readonly type: string
  /** Parameter values in SI base units (ohms, volts, amperes). Missing keys take the registry default. */
  readonly params: Params
  readonly position: Point
  readonly rotation: Rotation
}

/** A polyline. Every point on it, and every point where it touches a terminal or a wire end, is one node. */
export interface Wire {
  readonly id: string
  readonly points: readonly Point[]
}

export interface Circuit {
  readonly components: readonly ComponentInstance[]
  readonly wires: readonly Wire[]
}
