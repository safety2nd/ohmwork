import katex from 'katex'
import 'katex/dist/katex.min.css'
import { memo, useLayoutEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { checkAnswer, formatSILatex, parseValue, type Exercise, type Step } from '../../core'
import { strings } from '../../i18n'
import { editorStore, START, type PracticeProgress } from '../store'
import { afterAnswer, afterShow, practicePosition } from './practice'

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
  /** In practice mode: answered by the student, or shown on request. */
  readonly status?: 'answered' | 'shown'
}

const StepItem = memo(function StepItem({ step, index, active, status }: StepItemProps) {
  return (
    // The whole step is tappable; the button gives keyboard and screen reader access.
    <li className={`step${active ? ' active' : ''}`} onClick={() => editorStore.getState().toggleStep(index)}>
      <button type="button" className="step-header" aria-pressed={active}>
        <span className="step-number">{index + 1}</span>
        <span className="step-title">{step.title}</span>
        {status === 'answered' && (
          <span className="step-status answered" aria-label={strings.practice.correct}>
            ✓
          </span>
        )}
        {status === 'shown' && <span className="step-status shown">{strings.practice.shown}</span>}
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

/**
 * "Your turn": steps unlock one at a time. Each question is checked against the solver's
 * answer; a recognised wrong answer says what probably went wrong.
 */
export function PracticeList({
  steps,
  progress,
  activeStep,
}: {
  steps: readonly Step[]
  progress: PracticeProgress
  activeStep: number | null
}) {
  const position = practicePosition(steps, progress)
  const reached = position.done ? steps.length : position.step
  const upcoming = position.done ? 0 : steps.length - reached - 1
  return (
    <ol className="steps practice">
      {steps.slice(0, reached).map((step, i) => (
        <StepItem
          key={`${i}:${step.title}`}
          step={step}
          index={i}
          active={activeStep === i}
          status={progress.shown.includes(i) ? 'shown' : step.exercises?.length ? 'answered' : undefined}
        />
      ))}
      {!position.done && (
        <PracticeStep
          key={`${position.step}:${position.exercise}`}
          steps={steps}
          index={position.step}
          exerciseIndex={position.exercise}
          progress={progress}
        />
      )}
      {upcoming > 0 && <li className="steps-upcoming">{strings.practice.upcoming(upcoming)}</li>}
      {position.done && (
        <li className="practice-done" role="status">
          <p>{strings.practice.done}</p>
          <button type="button" className="text-button" onClick={() => editorStore.getState().setPractice(START)}>
            {strings.practice.restart}
          </button>
        </li>
      )}
    </ol>
  )
}

type Feedback = { readonly kind: 'mistake' | 'wrong' | 'invalid'; readonly message: string }

function PracticeStep({
  steps,
  index,
  exerciseIndex,
  progress,
}: {
  steps: readonly Step[]
  index: number
  exerciseIndex: number
  progress: PracticeProgress
}) {
  const step = steps[index]
  const exercises = step.exercises ?? []
  const exercise = exercises[exerciseIndex]
  const [text, setText] = useState('')
  const [feedback, setFeedback] = useState<Feedback | null>(null)
  const [showHint, setShowHint] = useState(false)
  const input = useRef<HTMLInputElement>(null)

  // After a correct answer, carry on typing in the next question's box.
  useLayoutEffect(() => {
    if (progress.focus) input.current?.focus({ preventScroll: false })
  }, [progress.focus])

  if (!exercise) return null
  const store = editorStore.getState()

  const check = (event: FormEvent) => {
    event.preventDefault()
    const value = parseValue(text, exercise.unit)
    if (value === null) {
      setFeedback({ kind: 'invalid', message: strings.practice.notANumber })
      return
    }
    const verdict = checkAnswer(exercise, value, strings.steps)
    if (verdict.kind === 'correct') store.setPractice(afterAnswer(steps, index, exerciseIndex, progress))
    else if (verdict.kind === 'mistake') setFeedback({ kind: 'mistake', message: verdict.message })
    else setFeedback({ kind: 'wrong', message: strings.practice.wrong })
  }

  const feedbackId = `practice-feedback-${index}`
  return (
    <li className="step practice-step">
      <div className="step-header">
        <span className="step-number">{index + 1}</span>
        <span className="step-title">{step.title}</span>
      </div>
      {exercises.slice(0, exerciseIndex).map((done, i) => (
        <Formula key={i} latex={answered(done)} className="result" />
      ))}
      <Formula latex={exercise.promptLatex} />
      {showHint && (
        <div className="practice-hint">
          <p>{exercise.hint}</p>
          {step.formulaLatex && <Formula latex={step.formulaLatex} />}
        </div>
      )}
      <form className="practice-answer" onSubmit={check}>
        <label className="value-field">
          <span className="visually-hidden">{strings.practice.answerLabel}</span>
          <input
            ref={input}
            value={text}
            onChange={(e) => {
              setText(e.target.value)
              setFeedback(null)
            }}
            placeholder={strings.practice.answerLabel}
            aria-describedby={feedback ? feedbackId : undefined}
            aria-invalid={feedback ? true : undefined}
            inputMode="text"
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            enterKeyHint="go"
          />
          <span className="unit">{exercise.unit}</span>
        </label>
        <button type="submit" className="primary-button">
          {strings.practice.check}
        </button>
      </form>
      {feedback && (
        <p id={feedbackId} className={`practice-feedback ${feedback.kind}`} role="status">
          {feedback.message}
        </p>
      )}
      <div className="practice-actions">
        {!showHint && (
          <button type="button" className="text-button" onClick={() => setShowHint(true)}>
            {strings.practice.hint}
          </button>
        )}
        <button type="button" className="text-button" onClick={() => store.setPractice(afterShow(index, progress))}>
          {strings.practice.showMe}
        </button>
      </div>
    </li>
  )
}

/** "R_p = ?" with the answer filled in, for questions already answered in the same step. */
function answered(exercise: Exercise): string {
  return exercise.promptLatex.replace('\\,?', formatSILatex(exercise.answer, exercise.unit))
}
