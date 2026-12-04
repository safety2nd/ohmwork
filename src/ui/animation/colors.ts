/**
 * One colour per branch, shared by its wires, its moving dots and its current labels. Chosen to
 * read on the dark background and to stay clear of the orange step highlight, red errors and
 * amber voltages.
 */
export const BRANCH_COLORS = ['#5cc8ff', '#7bd88f', '#f78fb3', '#b39dff', '#4fd1c5', '#d4e157', '#ffb3e6', '#8fa8ff'] as const

/** Dots on wire that carries several branches' current. */
export const MIXED_FLOW_COLOR = '#e6e8ee'

export function branchColor(branch: number | null): string {
  return branch === null ? MIXED_FLOW_COLOR : BRANCH_COLORS[branch % BRANCH_COLORS.length]
}
