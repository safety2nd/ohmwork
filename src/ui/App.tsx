import { strings } from '../i18n'

/** Placeholder shell. The editor, steps panel and animation arrive in later milestones. */
export function App() {
  return (
    <main className="placeholder">
      <h1>{strings.appTitle}</h1>
      <p>{strings.appTagline}</p>
      <p className="muted">{strings.comingSoon}</p>
    </main>
  )
}
