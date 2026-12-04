/**
 * Every string the student sees lives in this file, so the app can be translated later
 * by adding a sibling file with the same shape.
 */
import type { CircuitErrorCode } from '../core/errors'
import type { ExampleKey } from '../core/examples'

type Names = readonly string[]

/** "R1", "R1 and R2", "R1, R2 and R3" */
export function listNames(names: Names): string {
  if (names.length <= 1) return names[0] ?? ''
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
}

const isAre = (names: Names) => (names.length === 1 ? 'is' : 'are')
const itThem = (names: Names) => (names.length === 1 ? 'it' : 'them')

const errors: Record<CircuitErrorCode, (names: Names) => string> = {
  unknownComponent: (names) =>
    `${listNames(names)} ${isAre(names)} a kind of part this version doesn't know. Delete ${itThem(names)} to continue.`,
  invalidValue: (names) =>
    `${listNames(names)} ${names.length === 1 ? 'has a value' : 'have values'} outside the allowed range. ` +
    'Resistances go from 1 mΩ to 1 GΩ; voltages up to 1 MV and currents up to 1 MA, either way round.',
  noSource: () => 'Add a voltage or current source. Without one, nothing pushes current around the circuit.',
  voltageSourceShorted: (names) =>
    `${listNames(names)} ${isAre(names)} shorted: a wire joins the + and − terminals directly. ` +
    'An ideal voltage source with nothing but a wire across it would drive an infinite current. Remove the wire or put a resistor in its path.',
  disconnected: (names) =>
    `${listNames(names)} ${isAre(names)} not connected to the rest of the circuit. Connect ${itThem(names)} with a wire, or delete ${itThem(names)}.`,
  openCircuit: (names) =>
    `Open circuit: ${listNames(names)} ${isAre(names)} not part of a closed loop, so no current can flow through ${itThem(names)}. ` +
    'Check that both ends are connected.',
  voltageSourcesConflict: (names) =>
    names.length === 2
      ? `${listNames(names)} are connected in parallel but have different voltages. ` +
        'Two ideal voltage sources in parallel must have the same voltage, otherwise the current between them would be infinite.'
      : `${listNames(names)} form a loop of voltage sources whose voltages don't add up to zero, which breaks Kirchhoff's voltage law. ` +
        'Change a value or put a resistor in the loop.',
  voltageSourcesParallel: (names) =>
    names.length === 2
      ? `${listNames(names)} are connected directly in parallel. They agree on the voltage, but there is no way to tell how the current splits between them. Remove one of them.`
      : `${listNames(names)} form a loop made only of voltage sources, so the current around it can't be worked out. Remove one of them or put a resistor in the loop.`,
  currentSourcesSeries: (names) =>
    `${listNames(names)} are current sources in series with nothing else to carry current where they meet. ` +
    'Each one tries to force its own current, so the circuit has no consistent solution. Remove one, or connect a resistor across one of them.',
  singular: () =>
    "This circuit can't be solved: its equations have no single answer. Look for loops made only of voltage sources, " +
    'or parts connected to the rest only through current sources.',
}

/** Step titles. Names are plain text (R1, Rp, node B); formulas live in the LaTeX fields. */
const steps = {
  methods: {
    reduction: 'Series–parallel reduction',
    nodal: 'Nodal analysis',
  },
  // Series–parallel reduction
  parallel: (names: Names) => `${listNames(names)} are in parallel`,
  series: (names: Names) => `${listNames(names)} are in series`,
  totalCurrent: (source: string) => `Total current from ${source} (Ohm's law)`,
  sourceVoltage: (source: string) => `Voltage across ${source} (Ohm's law)`,
  voltageDivider: (name: string) => `Voltage across ${name} (voltage divider)`,
  currentDivider: (name: string) => `Current through ${name} (current divider)`,
  // Nodal analysis
  referenceGround: (node: string) => `Node ${node} is grounded: take it as the reference, 0 V`,
  referenceVoltageSource: (node: string, source: string) =>
    `There's no ground symbol, so take node ${node}, at the − terminal of ${source}, as the reference: 0 V`,
  referenceCurrentSource: (node: string, source: string) =>
    `There's no ground symbol, so take node ${node}, where current enters ${source}, as the reference: 0 V`,
  referenceFirstNode: (node: string) => `Take node ${node} as the reference: 0 V`,
  knownNode: (node: string, source: string) => `${source} sets the voltage of node ${node}`,
  kcl: (node: string) => `Kirchhoff's current law at node ${node}`,
  kclSupernode: (nodes: Names, sources: Names) =>
    `${listNames(sources)} ${sources.length === 1 ? 'joins' : 'join'} nodes ${listNames(nodes)} into a supernode: ` +
    "Kirchhoff's current law around it",
  supernodeConstraint: (source: string) => `${source} fixes the voltage difference inside the supernode`,
  system: 'Collect the equations',
  solveOne: (node: string) => `Solve for the voltage at node ${node}`,
  solveMany: 'Solve the equations for the node voltages',
  branchCurrent: (name: string) => `Current through ${name} (Ohm's law)`,
  shorted: (name: string, node: string) =>
    `${name} has both ends on node ${node}, so it is shorted and no current flows through it`,
  sourceInSeries: (source: string, partner: string) =>
    `${source} is in series with ${partner}, so it carries the same current`,
  sourceKcl: (source: string, node: string) => `Current through ${source} (Kirchhoff's current law at node ${node})`,
  currentSourceVoltage: (source: string) => `Voltage across ${source}`,
}

export type StepStrings = typeof steps

/** Names of component types, by registry type. A new component type needs an entry here. */
const components: Readonly<Record<string, string>> = {
  resistor: 'Resistor',
  voltageSource: 'Voltage source',
  currentSource: 'Current source',
  ground: 'Ground',
}

/** Names of parameters, by parameter key. */
const params: Readonly<Record<string, string>> = {
  resistance: 'Resistance',
  voltage: 'Voltage',
  current: 'Current',
}

const editor = {
  canvas: 'Circuit diagram. Tap a part to edit it, drag it to move it, or drag from a terminal to draw a wire.',
  palette: 'Add a part',
  undo: 'Undo',
  redo: 'Redo',
  fit: 'Fit the circuit to the screen',
  rotate: 'Rotate',
  delete: 'Delete',
  done: 'Done',
  cancel: 'Cancel',
  wire: 'Wire',
  play: 'Play the current animation',
  pause: 'Pause the current animation',
  examples: 'Examples',
  emptyCanvas: 'Empty canvas',
  share: 'Share a link to this circuit',
  emptyHint: 'Tap a part above, then tap here to place it. Drag from the end of a part to draw a wire.',
  placeHint: (name: string) => `Tap the canvas to place the ${name.toLowerCase()}`,
  valueHint: 'Prefixes: p n µ m k M G, e.g. 4.7k, 10m, 1M',
  invalidNumber: 'Type a number, such as 4.7k, 10m or 1M',
  outOfRange: (min: string, max: string) => `Use a value from ${min} to ${max}`,
}

const share = {
  title: 'Ohmwork circuit',
  copied: 'Link copied. Anyone who opens it sees this circuit.',
  copyPrompt: 'Copy this link:',
  badLink: "That link doesn't hold a circuit this version can read, so here is an example instead.",
}

const panel = {
  heading: 'Worked steps',
  errorHint: 'The parts involved are shown in red.',
  equivalentResistance: (source: string) => `Resistance seen by ${source}`,
  methodIntro: {
    reduction:
      'One source, and the resistors combine in series and parallel: collapse them into a single resistor, ' +
      "use Ohm's law for the total current, then work back out to each resistor.",
    nodal:
      "Pick a reference node, write Kirchhoff's current law at each of the other nodes, " +
      "solve for the node voltages, then use Ohm's law for each current.",
  },
  hint: 'Tap a step to highlight the parts it uses.',
  unavailable: "Worked steps aren't available for this circuit yet.",
  loading: 'Loading the steps…',
}

export const en = {
  appTitle: 'Ohmwork',
  appTagline: 'Draw a DC circuit and see every voltage and current, worked out step by step.',
  empty: 'Add a component from the palette to start.',
  components,
  params,
  editor,
  panel,
  share,
  errors,
  steps,
  examples: {
    seriesParallel: 'Series–parallel',
    wheatstone: 'Wheatstone bridge',
    twoSources: 'Two sources',
  } satisfies Record<ExampleKey, string>,
}

export type Strings = typeof en
