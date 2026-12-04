# Ohmwork

Draw a DC circuit and get every voltage and current, worked out step by step the way a textbook would.

**[Open Ohmwork →](https://safety2nd.github.io/ohmwork/)**

<p align="center">
  <img src="docs/screenshot-desktop.png" alt="Ohmwork on a laptop: a series-parallel circuit with every voltage and current labelled, coloured dots showing current flow, and the worked series-parallel reduction beside it" width="68%">
  &nbsp;
  <img src="docs/screenshot-phone.png" alt="Ohmwork on a phone: a Wheatstone bridge with the parts around node B highlighted, above the step that writes Kirchhoff's current law at node B" width="24%">
</p>

Free and open source. It runs entirely in your browser: no accounts, no server, no tracking.

## What it does

- **Draw** resistors, DC voltage and current sources, wires and ground on a grid, with a mouse or a finger.
- **Solve as you draw.** Every change re-solves the circuit: node voltages, the current through and voltage across every part, power, and the resistance the source sees.
- **Show the working.** Circuits with one source that reduce in series and parallel get a series–parallel reduction (combine, apply Ohm's law, then divide back out). Everything else gets nodal analysis, with supernodes where voltage sources need them. Tap a step to highlight the parts it uses.
- **Let the student do it.** Switch to *Your turn* and the working is hidden: the student works out each step on the circuit they drew, and Ohmwork checks every answer against the solver. A wrong answer gets a reason, not just a cross: added parallel resistors as if in series, a divider ratio upside down, a resistor left out of KCL, the total current instead of a branch's share, a wrong sign or prefix.
- **Animate the current.** Dots run along each branch in the direction of conventional current, faster for bigger currents, each branch in its own colour.
- **Explain what's wrong** in plain language: no source, an open circuit, a shorted voltage source, voltage sources in parallel, current sources in series, or parts not connected to the rest.
- **Share** a circuit as a link, or as an exercise that opens with the working hidden: a teacher draws a circuit, shares the link, and students work it out. Three worked examples are built in.

## Using it

| To | Do this |
| --- | --- |
| Add a part | Tap it in the palette, then tap the canvas |
| Change a value | Tap the part and type, e.g. `4.7k`, `10m`, `1M`, `4k7`, `2.2 kΩ` (m is milli, M is mega) |
| Move a part | Drag it; wires attached to it follow |
| Draw a wire | Drag from a part's terminal, or from a wire to branch off it |
| Pan and zoom | Drag empty canvas; pinch, or Ctrl/⌘ + scroll; the fit button shows everything |
| Rotate or delete | Use the bar that appears over a selected part (or R and Delete on a keyboard) |
| Undo | The arrows in the top bar, or Ctrl/⌘ + Z |
| Practise | Tap *Your turn* above the steps, type each answer (prefixes work: `471m`) and press Check. *Hint* shows the formula; *Show me* reveals the step |
| Share | The share button: *Share this circuit*, or *Share as an exercise* to send it with the working hidden |

Node letters (A, B, C, …) on the canvas match the ones the steps use.

## Running it locally

You need [Node.js](https://nodejs.org/) 20.19 or newer (24 is what CI uses; see `.nvmrc`) and [pnpm](https://pnpm.io/). The repository pins its pnpm version, so `corepack enable` (bundled with Node up to 24) sets it up; otherwise `npm install --global pnpm`.

```sh
pnpm install
pnpm dev            # http://localhost:5173/ohmwork/
```

| Command | What it does |
| --- | --- |
| `pnpm dev` | Development server with hot reload |
| `pnpm test` | Unit tests (Vitest) |
| `pnpm test:e2e` | End-to-end smoke tests against a production build (Playwright; run `pnpm exec playwright install chromium` once first) |
| `pnpm lint` | ESLint |
| `pnpm typecheck` | TypeScript, strict |
| `pnpm build` | Production build into `dist/` |
| `pnpm preview` | Serve the production build |

## How it works

```
src/
  core/            pure TypeScript: no React, no DOM (enforced by tsconfig.core.json and ESLint)
    model/         circuit data types, the component registry, share-link format
    netlist/       drawing → nodes (union-find) and branches; topology checks behind the error messages
    solver/        modified nodal analysis (MNA), Gaussian elimination with partial pivoting
    steps/         step generators that explain the solver's numbers: reduction and nodal
    examples/      the three built-in circuits
  i18n/en.ts       every string the student sees
  ui/              React: editor canvas, steps panel (KaTeX), current animation, share links
```

The solver produces the numbers; the step generators only explain them. Steps that work out a value also carry an exercise for practice mode: the answer, a hint, and the wrong answers students typically reach (each computed from the circuit, with a message saying what went wrong). The checker accepts answers within 1%, since students round to 3 significant figures, and also recognises a wrong sign, a wrong prefix or a reciprocal. Every number a step works out is checked against the solver in the tests (to within 1e-9 of the circuit's largest voltage or current), and the reduction generator checks itself before it is used.

The linear algebra is written against a small scalar interface (`add`, `sub`, `mul`, `div`, `abs`), so complex numbers can be swapped in for AC analysis later.

## Adding a component

A component type is one module in `src/core/model/components/`. The palette, placing, rotating, value editing (with range checks), wiring, solving, labels, current animation and share links all read the registry, so none of them need changing.

1. **Write the definition.** Copy `resistor.ts` as a starting point. A `ComponentDef` has:

   | Field | Purpose |
   | --- | --- |
   | `type`, `prefix` | Registry key (`'resistor'`) and designator prefix (`'R'` → R1, R2…). The prefix must be unique; it is also how share links name the type. `W` is taken by wires. |
   | `kind` | `'passive'`, `'voltageSource'`, `'currentSource'` or `'ground'`: how the netlist checks and the steps treat it |
   | `terminals` | Terminal positions in grid units, before rotation. Keep them on whole units. |
   | `params` | Values with symbol, SI unit, default and allowed range |
   | `symbol` | SVG path data in grid units (`strokes`, `fills`) and a bounding box |
   | `animation` | `{ kind: 'flow', path }` from terminal 0 to terminal 1 (a whole number of grid units long, so the dots stay in step), or `{ kind: 'none' }` |
   | `extraUnknowns`, `stamp(ctx)` | How it adds itself to the MNA system: `ctx.add(row, col, value)`, `ctx.addRhs(row, value)`, rows from `ctx.node(terminal)` and `ctx.extra(k)` |
   | `current(ctx)` | Current entering terminal 0 and leaving terminal 1, from the solved system |
   | `resistance(params)` | Optional: for parts that behave as a plain resistance, so the step generators can use them |
   | `sourceValue(params)` | Optional: the source's volts or amperes |

   Sign conventions: voltage is v(terminal 0) − v(terminal 1); current enters terminal 0; power is their product and is positive when the part absorbs power.

2. **Register it** in `builtInComponents` in `src/core/model/components/index.ts` (the order there is the palette order).
3. **Name it** in `src/i18n/en.ts`: add its type to `components` and any new parameter to `params`.
4. **Test it.** The registry test checks every definition's shape automatically; add a test that solves a circuit using the new part (see `src/core/model/registry.test.ts`, which adds a conductance element this way).

The worked steps understand passive parts with `resistance()` and the two source kinds. For anything else the panel says steps aren't available yet; teaching the step generators about a new kind of part happens in `src/core/steps/`.

## Share links

A link holds the whole circuit after the `#`, for example (test circuit 1):

```
#v1~V1,V,0,2,0,20;R1,R,4,0,0,5;R2,R,4,4,0,10;R3,R,9,2,1,10;R4,R,14,2,1,15;R5,R,19,2,1,20~W1,0,0,2,0;W2,6,0,19,0;W3,0,4,2,4;W4,6,4,19,4
```

That is `v1~parts~wires`: each part is `id,prefix,x,y,quarterTurns,values…` and each wire is `id,x1,y1,x2,y2,…`. Adding `&practice` at the end opens the circuit as an exercise, with the working hidden. The address bar follows the circuit as you edit, so reloading keeps your work. Old links keep working: a new format would get a new version prefix.

## Deploying

Every push to `main` runs `.github/workflows/deploy.yml`, which checks and builds the site and publishes it to GitHub Pages. In the repository's settings, set **Pages → Source** to **GitHub Actions**. The site is served from `/ohmwork/`; if the repository is renamed, change `REPO_NAME` in `vite.config.ts`.

## Not yet

Ideas the code is designed to grow into: AC steady state (capacitors and inductors as complex impedances, phasors, resonance), RC and RL transients, Thevenin and Norton equivalents, superposition, delta–wye conversion in the reduction steps, exporting the animation as a video, and translations (all strings are already in one file).

## Contributing

Bug reports, translations and new components are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE) © 2026 safety2nd
