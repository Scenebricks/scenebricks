import { useState, useEffect } from 'react'
import type { Revision } from '../../packages/cli/history'
import { Code, repository, type Entry } from './common'
import { History, ArrowUpRight } from 'lucide-react'
type HistoryFile = { head: string | null; revisions: Record<string, Revision[]> }
export function useHistory() {
  const [data, set] = useState<HistoryFile>()
  useEffect(() => {
    let active = true
    fetch('./registry/history.json')
      .then((r) => r.json())
      .then((v) => {
        if (active) set(v)
      })
      .catch(() => {
        if (active) set({ head: null, revisions: {} })
      })
    return () => {
      active = false
    }
  }, [])
  return data
}

export function Revisions({ m, data }: { m: Entry; data?: HistoryFile }) {
  const [selected, choose] = useState(0)
  const list = data?.revisions[m.id] ?? []
  const rev = list[selected]
  return (
    <details className="history" id="revisions">
      <summary>
        <History size={16} />
        Revision history <span>{list.length || ''}</span>
      </summary>
      {!data ? (
        'Loading history…'
      ) : !rev ? (
        <p>No installable Git snapshots in this checkout.</p>
      ) : (
        <>
          <label>
            Choose a revision
            <select
              aria-label="Choose a revision"
              value={selected}
              onChange={(e) => choose(+e.target.value)}
            >
              {list.map((r, i) => (
                <option key={r.commit} value={i}>
                  {'v' + r.version} · {r.date.slice(0, 10)} · {r.commit.slice(0, 8)}
                  {r.tags.length ? ' · Tagged' : ''}
                </option>
              ))}
            </select>
          </label>
          <p>
            {rev.tags.length ? 'Release tags · ' + rev.tags.join(', ') : 'Development snapshot'} ·{' '}
            {rev.date.slice(0, 10)} <code>{rev.commit.slice(0, 8)}</code>
          </p>
          {rev.changed.length > 0 && <p>Changed files · {rev.changed.join(', ')}</p>}
          <p>
            Use a fresh project folder to try this revision with its original module dependencies. Review
            the changes before installing.
          </p>
          <Code
            value={
              'npm run om -- add ' +
              rev.id +
              '@' +
              rev.version +
              ' --revision ' +
              rev.commit +
              ' --project ../revision-app'
            }
          />
          <p>Compare this snapshot with the current checkout.</p>
          <Code
            value={
              'git diff ' +
              rev.commit +
              ' HEAD -- ' +
              [
                ...new Set([
                  rev.path,
                  m.source,
                  ...(m.runtime ? ['packages/core'] : []),
                  ...Object.keys(m.dependencies).map((id) => '"modules/*/' + id + '"'),
                ]),
              ].join(' ')
            }
          />
          {repository && (
            <a href={repository + '/compare/' + rev.commit + '...main'}>
              Compare on GitHub <ArrowUpRight size={14} />
            </a>
          )}
          <p>Test badges apply to the current build only. Review old code before use.</p>
        </>
      )}
    </details>
  )
}
