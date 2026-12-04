import type { ComponentDef } from '../model/registry'
import type { Params, Point } from '../model/types'

export interface TerminalRef {
  readonly componentId: string
  readonly terminal: number
}

/** A straight piece of wire, split wherever a terminal or another wire end touches it. */
export interface WireSegment {
  readonly wireId: string
  readonly a: Point
  readonly b: Point
}

export interface NetNode {
  /** Position in Netlist.nodes. Nodes are ordered by name, with the reference node last. */
  readonly index: number
  /** Letter shown to the student: A, B, C, … */
  readonly name: string
  readonly isReference: boolean
  /** True when a ground symbol sits on this node. */
  readonly hasGround: boolean
  /** Every terminal on this node, including ground symbols. */
  readonly terminals: readonly TerminalRef[]
  readonly wireIds: readonly string[]
  readonly segments: readonly WireSegment[]
  /** Top-most, then left-most point of the node. Used for naming order and label placement. */
  readonly anchor: Point
  /** Number of current-carrying terminals (ground symbols don't count). */
  readonly degree: number
}

/** A current-carrying component (everything except ground symbols). */
export interface NetElement {
  readonly componentId: string
  readonly def: ComponentDef
  /** Parameter values with defaults filled in. */
  readonly params: Params
  /** Node index for each terminal. */
  readonly nodes: readonly number[]
}

export interface BranchElement {
  readonly componentId: string
  /** +1 when the element's terminal 0 faces the branch's `from` end, −1 otherwise. */
  readonly sign: 1 | -1
}

/**
 * A chain of elements in series: they share one current. Interior nodes of the chain have
 * exactly two current-carrying terminals. A closed loop with no junctions has from === to.
 */
export interface NetBranch {
  readonly index: number
  /** Ordered from `from` to `to`. */
  readonly elements: readonly BranchElement[]
  readonly from: number
  readonly to: number
  /** Node indices along the chain, from `from` to `to`. */
  readonly nodes: readonly number[]
}

/** How the reference node was chosen, so the steps can explain it. */
export type ReferenceReason = 'ground' | 'voltageSource' | 'currentSource' | 'firstNode' | 'none'

export interface Netlist {
  readonly nodes: readonly NetNode[]
  readonly elements: readonly NetElement[]
  readonly groundIds: readonly string[]
  /** Index of the reference node, or -1 when there are no nodes. */
  readonly reference: number
  readonly referenceReason: ReferenceReason
  /** Component whose terminal set the reference when there is no ground symbol. */
  readonly referenceComponentId: string | null
  readonly branches: readonly NetBranch[]
  /** Node index for each terminal of every component, ground symbols included. */
  readonly componentNodes: Readonly<Record<string, readonly number[]>>
  /** Branch index for every element. */
  readonly elementBranch: Readonly<Record<string, number>>
  /** Wires that touch no terminal at all. */
  readonly floatingWireIds: readonly string[]
}
