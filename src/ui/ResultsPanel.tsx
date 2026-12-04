import { formatSI, type Analysis } from '../core'
import { strings } from '../i18n'

/** What the solver says about the circuit. The worked steps will live here too. */
export function ResultsPanel({ analysis }: { analysis: Analysis }) {
  return (
    <aside className="panel" aria-labelledby="panel-heading">
      <h2 id="panel-heading">{strings.panel.heading}</h2>
      {analysis.status === 'empty' && <p className="status">{strings.empty}</p>}
      {analysis.status === 'error' && (
        <p className="status error" role="alert">
          {strings.errors[analysis.error.code](analysis.error.componentIds)}
        </p>
      )}
      {analysis.status === 'solved' && (
        <>
          <p className="status ok" role="status">
            {strings.panel.solved}
          </p>
          {analysis.solution.equivalentResistance !== null && (
            <p className="figure">
              <span>{strings.panel.equivalentResistance(analysis.solution.sourceIds[0])}</span>
              <strong>{formatSI(analysis.solution.equivalentResistance, 'Ω')}</strong>
            </p>
          )}
        </>
      )}
    </aside>
  )
}
