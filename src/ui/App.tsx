import { useMemo } from 'react'
import { generateSteps } from '../core'
import { strings } from '../i18n'
import { FlowToggle } from './animation/FlowToggle'
import { Canvas } from './editor/Canvas'
import { Palette, PlaceHint } from './editor/Palette'
import { SelectionBar } from './editor/SelectionBar'
import { useAnalysis, useEditor } from './hooks'
import { useKeyboardShortcuts } from './keyboard'
import { highlightOf } from './steps/highlight'
import { StepsPanel } from './steps/StepsPanel'
import { Toolbar } from './Toolbar'

export function App() {
  const analysis = useAnalysis()
  const steps = useMemo(
    () => (analysis.status === 'solved' ? generateSteps(analysis.netlist, analysis.solution) : null),
    [analysis],
  )
  const activeStep = useEditor((s) => s.activeStep)
  const step = activeStep !== null ? steps?.steps[activeStep] : undefined
  const highlight = useMemo(
    () => (step && analysis.status === 'solved' ? highlightOf(step, analysis.netlist) : null),
    [step, analysis],
  )
  useKeyboardShortcuts()
  return (
    <div className="app">
      <header className="topbar">
        <h1>{strings.appTitle}</h1>
        <Toolbar />
      </header>
      <Palette />
      <main className="stage">
        <Canvas analysis={analysis} highlight={highlight} />
        <PlaceHint />
        <SelectionBar />
        <FlowToggle visible={analysis.status === 'solved'} />
      </main>
      <StepsPanel analysis={analysis} steps={steps} />
    </div>
  )
}
