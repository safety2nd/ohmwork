import { strings } from '../i18n'
import { Canvas } from './editor/Canvas'
import { Palette, PlaceHint } from './editor/Palette'
import { SelectionBar } from './editor/SelectionBar'
import { useAnalysis } from './hooks'
import { useKeyboardShortcuts } from './keyboard'
import { ResultsPanel } from './ResultsPanel'
import { Toolbar } from './Toolbar'

export function App() {
  const analysis = useAnalysis()
  useKeyboardShortcuts()
  return (
    <div className="app">
      <header className="topbar">
        <h1>{strings.appTitle}</h1>
        <Toolbar />
      </header>
      <Palette />
      <main className="stage">
        <Canvas analysis={analysis} />
        <PlaceHint />
        <SelectionBar />
      </main>
      <ResultsPanel analysis={analysis} />
    </div>
  )
}
