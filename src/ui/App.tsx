import { useMemo } from 'react'
import { generateSteps } from '../core'
import { strings } from '../i18n'
import { FlowToggle } from './animation/FlowToggle'
import { Canvas } from './editor/Canvas'
import { Palette, PlaceHint } from './editor/Palette'
import { SelectionBar } from './editor/SelectionBar'
import { useAnalysis, useEditor } from './hooks'
import { useLinkSync } from './share/useLinkSync'
import { useKeyboardShortcuts } from './keyboard'
import { highlightOf } from './steps/highlight'
import { practicePosition } from './steps/practice'
import { StepsPanel } from './steps/StepsPanel'
import { EmptyHint, Toast } from './Toast'
import { Toolbar } from './Toolbar'

export function App() {
  const analysis = useAnalysis()
  const steps = useMemo(
    () => (analysis.status === 'solved' ? generateSteps(analysis.netlist, analysis.solution) : null),
    [analysis],
  )
  const activeStep = useEditor((s) => s.activeStep)
  const mode = useEditor((s) => s.mode)
  const progress = useEditor((s) => s.practice)
  // In practice mode the answers stay off the diagram until the student has worked them out,
  // and the parts of the question being asked are highlighted.
  const position = mode === 'practice' && steps ? practicePosition(steps.steps, progress) : null
  const hideResults = position !== null && !position.done
  const focusStep = activeStep ?? (position && !position.done ? position.step : null)
  const step = focusStep !== null ? steps?.steps[focusStep] : undefined
  const highlight = useMemo(
    () => (step && analysis.status === 'solved' ? highlightOf(step, analysis.netlist) : null),
    [step, analysis],
  )
  const isEmpty = useEditor((s) => s.circuit.components.length === 0)
  useKeyboardShortcuts()
  useLinkSync()
  return (
    <div className="app">
      <header className="topbar">
        <h1>{strings.appTitle}</h1>
        <Toolbar />
      </header>
      <Palette />
      <main className="stage">
        <Canvas analysis={analysis} highlight={highlight} hideResults={hideResults} />
        <PlaceHint />
        <SelectionBar />
        <EmptyHint visible={isEmpty} text={strings.editor.emptyHint} />
        <FlowToggle visible={analysis.status === 'solved'} />
        <Toast />
      </main>
      <StepsPanel analysis={analysis} steps={steps} />
    </div>
  )
}
