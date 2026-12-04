import { lazy, Suspense } from 'react'
import { formatSI, type Analysis, type StepsResult } from '../../core'
import { strings } from '../../i18n'
import { useEditor } from '../hooks'
import { editorStore, type Mode } from '../store'
import { practicePosition, stepsDone } from './practice'

const StepList = lazy(() => import('./StepList').then((m) => ({ default: m.StepList })))
const PracticeList = lazy(() => import('./StepList').then((m) => ({ default: m.PracticeList })))

/** The worked solution, the student's own attempt at it, or why there isn't one. */
export function StepsPanel({ analysis, steps }: { analysis: Analysis; steps: StepsResult | null }) {
  const activeStep = useEditor((s) => s.activeStep)
  const mode = useEditor((s) => s.mode)
  const progress = useEditor((s) => s.practice)
  const practicing = mode === 'practice' && steps !== null
  const position = steps ? practicePosition(steps.steps, progress) : null
  const finished = !practicing || position?.done === true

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
          <ModeSwitch mode={mode} />
          <h3 className="method">{strings.steps.methods[steps.method]}</h3>
          <p className="intro">{strings.panel.methodIntro[steps.method]}</p>
          {finished && analysis.solution.equivalentResistance !== null && (
            <p className="figure">
              <span>{strings.panel.equivalentResistance(analysis.solution.sourceIds[0])}</span>
              <strong>{formatSI(analysis.solution.equivalentResistance, 'Ω')}</strong>
            </p>
          )}
          {practicing && position ? (
            <p className="hint">
              {strings.practice.intro}{' '}
              <strong className="practice-progress">
                {strings.practice.progress(stepsDone(steps.steps, position), steps.steps.length)}
              </strong>
            </p>
          ) : (
            <p className="hint">{strings.panel.hint}</p>
          )}
          <Suspense fallback={<p className="hint">{strings.panel.loading}</p>}>
            {practicing ? (
              <PracticeList steps={steps.steps} progress={progress} activeStep={activeStep} />
            ) : (
              <StepList steps={steps.steps} activeStep={activeStep} />
            )}
          </Suspense>
        </>
      )}
    </aside>
  )
}

/** Worked steps, or "Your turn". */
function ModeSwitch({ mode }: { mode: Mode }) {
  const options: { mode: Mode; label: string }[] = [
    { mode: 'worked', label: strings.practice.worked },
    { mode: 'practice', label: strings.practice.yourTurn },
  ]
  return (
    <div className="mode-switch" role="group" aria-label={strings.panel.heading}>
      {options.map((o) => (
        <button
          key={o.mode}
          type="button"
          aria-pressed={mode === o.mode}
          className={mode === o.mode ? 'selected' : ''}
          onClick={() => editorStore.getState().setMode(o.mode)}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}
