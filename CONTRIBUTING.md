# Contributing to Ohmwork

Thanks for helping. Ohmwork is meant for students, so changes are judged by one question: does this make a circuit easier to understand?

## Reporting a bug

Open an issue and include:

- **A share link to the circuit.** Press the share button and paste the link; it contains the whole circuit.
- What you expected, and what happened instead.
- Your browser and device (for example "Safari, iPhone 13" or "Chrome 140, Windows").

If a number looks wrong, say which one and what you think it should be. Hand calculations are very welcome.

## Setting up

You need Node.js 20.19 or newer (CI uses 24) and pnpm; see [Running it locally](README.md#running-it-locally).

```sh
pnpm install
pnpm dev
```

Before opening a pull request, run everything CI runs:

```sh
pnpm lint
pnpm typecheck
pnpm test
pnpm test:e2e     # once first: pnpm exec playwright install chromium
```

## Ground rules for the code

- **`src/core` stays pure.** No React, no DOM, no UI imports. `tsconfig.core.json` type-checks it without the DOM library and ESLint blocks the imports, so both will tell you.
- **The solver produces the numbers; the steps only explain them.** A step generator may recompute a value the way a student would (for example Req from series and parallel rules), but it must agree with the solver. `checkSteps` enforces this, and the tests run it over the examples and hundreds of random circuits.
- **Every string the student sees lives in `src/i18n/en.ts`.** No user-facing text in components or in the core.
- **Values are in SI base units** (ohms, volts, amperes) everywhere in code. Prefixes are for display only (`formatSI`, `parseValue`).
- **Test what you change.** Core changes need unit tests; UI behaviour worth protecting belongs in `e2e/`.
- **No new runtime dependencies without discussing it first** in an issue. The app ships React, Zustand and KaTeX, and that's deliberate.
- **Don't break share links.** The `v1` format in `src/core/model/share.ts` must keep reading old links. A new format needs a new version prefix, and `v1` stays readable.
- **Phones first.** Check changes at phone width (375 px) as well as on a desktop. Touch targets stay at least 44 px.

## Adding a component

See [Adding a component](README.md#adding-a-component) in the README. In short: one module in `src/core/model/components/`, one line in `builtInComponents`, its name in `src/i18n/en.ts`, and a test.

## Translating

All strings are in `src/i18n/en.ts`, typed as `Strings`. A translation is a sibling file of the same shape (for example `pl.ts`). There's no language switch yet, so open an issue first and we'll add one with the first translation.

## Commits and pull requests

- Keep pull requests focused: one fix or feature each.
- Write commit messages in the imperative ("Add an inductor", "Fix the arrow on reversed sources") and say why when it isn't obvious.
- CI runs lint, type-check and the tests on every push; it must pass before merging.

## License

By contributing, you agree that your contributions are licensed under the [MIT License](LICENSE).
