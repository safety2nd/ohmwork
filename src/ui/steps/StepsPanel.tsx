import { lazy, Suspense } from 'react'
import { formatSI, type Analysis, type StepsResult } from '../../core'
import { strings } from '../../i18n'
import { useEditor } from '../hooks'

const StepList = lazy(() => import('./StepList').then((m) => ({ default: m.StepList })))

/** The worked solution, or why there isn't one. */
export function StepsPanel({ analysis, steps }: { analysis: Analysis; steps: StepsResult | null }) {
  const activeStep = useEditor((s) => s.activeStep)
  return (
    <aside className="panel" aria-labelledby="panel-heading">
      <h2 id="panel-heading">{strings.panel.heading}</h2>
      {analysis.status === 'empty' && <p className="status">{strings.empty}</p>}
      {analysis.status === 'error' && (
        <div className="status error" role="alert">
          <p>{strings.errors[analysis.error.code](analysis.error.componentIds)}</p>
          {analysis.error.componentIds.length > 0 && <p className="error-hint">{strings.panel.errorHint}</p>}
        </div>
      )}
      {analysis.status === 'solved' && !steps && <p className="status">{strings.panel.unavailable}</p>}
      {analysis.status === 'solved' && steps && (
        <>
          <h3 className="method">{strings.steps.methods[steps.method]}</h3>
          <p className="intro">{strings.panel.methodIntro[steps.method]}</p>
          {analysis.solution.equivalentResistance !== null && (
            <p className="figure">
              <span>{strings.panel.equivalentResistance(analysis.solution.sourceIds[0])}</span>
              <strong>{formatSI(analysis.solution.equivalentResistance, 'Ω')}</strong>
            </p>
          )}
          <p className="hint">{strings.panel.hint}</p>
          <Suspense fallback={<p className="hint">{strings.panel.loading}</p>}>
            <StepList steps={steps.steps} activeStep={activeStep} />
          </Suspense>
        </>
      )}
    </aside>
  )
}
