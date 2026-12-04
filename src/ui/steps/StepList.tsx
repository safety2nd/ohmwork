import katex from 'katex'
import 'katex/dist/katex.min.css'
import { memo, useMemo } from 'react'
import type { Step } from '../../core'
import { editorStore } from '../store'

/** One line of maths, left-aligned display style. Our LaTeX only contains sanitised ids. */
function Formula({ latex, className }: { latex: string; className?: string }) {
  const html = useMemo(
    () => katex.renderToString(latex, { displayMode: true, fleqn: true, throwOnError: false }),
    [latex],
  )
  return <div className={`formula${className ? ` ${className}` : ''}`} dangerouslySetInnerHTML={{ __html: html }} />
}

interface StepItemProps {
  readonly step: Step
  readonly index: number
  readonly active: boolean
}

const StepItem = memo(function StepItem({ step, index, active }: StepItemProps) {
  return (
    // The whole step is tappable; the button gives keyboard and screen reader access.
    <li className={`step${active ? ' active' : ''}`} onClick={() => editorStore.getState().toggleStep(index)}>
      <button type="button" className="step-header" aria-pressed={active}>
        <span className="step-number">{index + 1}</span>
        <span className="step-title">{step.title}</span>
      </button>
      {step.formulaLatex && <Formula latex={step.formulaLatex} />}
      {step.substitutedLatex && <Formula latex={step.substitutedLatex} />}
      {step.resultLatex && <Formula latex={step.resultLatex} className="result" />}
    </li>
  )
})

/** The numbered steps. Loaded lazily, so KaTeX doesn't delay the editor. */
export function StepList({ steps, activeStep }: { steps: readonly Step[]; activeStep: number | null }) {
  return (
    <ol className="steps">
      {steps.map((step, i) => (
        <StepItem key={`${i}:${step.title}`} step={step} index={i} active={activeStep === i} />
      ))}
    </ol>
  )
}
