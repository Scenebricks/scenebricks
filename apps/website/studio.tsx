import { Revisions, useHistory } from './history'
import { useState, useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import {
  ArrowLeft,
  ArrowUpRight,
  History,
  Box,
  Palette,
  Download,
  Upload,
  Play,
  Square,
  RotateCcw,
  Maximize,
  Minimize,
  SlidersHorizontal,
  Terminal,
  CodeXml,
  Activity,
  Gamepad2,
} from 'lucide-react'
import { defaults, demoParameterGroups, validatePreset } from '../../packages/module-schema/config'
import { visualProfileLabels } from '../../packages/module-schema/types'
import type { Configuration, Demo } from '../playground/types'
import { movementIds } from '../playground/supported'
import { Code, Verified, label, download, profile, repository, type Entry } from './common'
import './studio.css'

type Props = { catalog: Entry[]; m: Entry; playground: boolean; code: boolean }
type Stats = Record<string, number | string | boolean | null>

function Instructions({ controls }: { controls: Record<string, string> }) {
  const [pad, setPad] = useState('PS5')
  const hasPads = !!controls.PS5 && !!controls.Xbox
  return (
    <div className="instructions">
      {hasPads && (
        <div className="pad-tips">
          <div role="group" aria-label="Controller tips">
            <Gamepad2 size={20} aria-hidden />
            {['PS5', 'Xbox'].map((name) => (
              <button key={name} aria-pressed={pad === name} onClick={() => setPad(name)}>
                {name}
              </button>
            ))}
          </div>
          <span aria-live="polite">{controls[pad]}</span>
        </div>
      )}
      {Object.entries(controls).map(([key, value]) =>
        hasPads && (key === 'PS5' || key === 'Xbox') ? null : (
          <span key={key}>
            <kbd>{key}</kbd>
            {value}
          </span>
        ),
      )}
    </div>
  )
}

function fields(
  m: Entry,
  config: Configuration,
  update: (v: Configuration) => void,
  group: 'all' | 'quick' | 'remaining' = 'all',
) {
  return (
    <div className={group === 'quick' ? 'fields quick' : 'fields'}>
      {Object.entries(m.parameters).map(([key, p]) => {
        if (group !== 'all' && (group === 'quick') !== (p.type === 'select')) return null
        const value = config[m.id][key]
        const change = (v: typeof value) => update({ ...config, [m.id]: { ...config[m.id], [key]: v } })
        return (
          <label className={'param ' + p.type} key={key}>
            <span>{p.label}</span>
            {p.type === 'number' ? (
              <>
                <output>
                  {value} {p.unit}
                </output>
                <input
                  aria-label={p.label}
                  type="range"
                  min={p.min}
                  max={p.max}
                  step={p.step}
                  value={+value}
                  style={{ backgroundSize: ((+value - p.min) / (p.max - p.min)) * 100 + '% 100%' }}
                  onChange={(e) => change(e.target.valueAsNumber)}
                />
              </>
            ) : p.type === 'boolean' ? (
              <input type="checkbox" checked={!!value} onChange={(e) => change(e.target.checked)} />
            ) : p.type === 'select' ? (
              <select
                aria-label={p.label}
                value={String(value)}
                onChange={(e) => change(e.target.value)}
              >
                {p.options.map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            ) : (
              <>
                <output>{value}</output>
                <input type="color" value={String(value)} onChange={(e) => change(e.target.value)} />
              </>
            )}
          </label>
        )
      })}
    </div>
  )
}
function Reference({ m, catalog, code, history }: Props & { history: ReturnType<typeof useHistory> }) {
  const [modelId, setModelId] = useState('')
  const withModel = m.referenceModel && modelId === m.id
  const [source, setSource] = useState('')
  const [show, toggle] = useState(code)
  const panel = useRef<HTMLElement>(null)
  useEffect(() => {
    if (!show) return
    fetch('./registry/' + m.id + '/index.ts')
      .then((r) => {
        if (!r.ok) throw Error()
        return r.text()
      })
      .then(setSource)
      .catch(() => setSource('Source unavailable'))
  }, [show, m.id])
  useEffect(() => {
    if (code) {
      toggle(true)
      panel.current?.scrollIntoView()
    }
  }, [code])
  const deps = Object.entries({ ...m.peers, ...m.dependencies })
  return (
    <article className="reference prose">
      <h2>
        <Terminal />
        Install locally
      </h2>
      {m.referenceModel && (
        <div className="row ref-tabs" role="group" aria-label="Installation contents">
          <button aria-pressed={!withModel} onClick={() => setModelId('')}>
            Mechanics only
          </button>
          <button aria-pressed={withModel} onClick={() => setModelId(m.id)}>
            With 3D model
          </button>
        </div>
      )}
      <Code
        value={
          'npm run om -- add ' +
          m.id +
          '@' +
          m.version +
          (withModel ? ' --with-model' : '') +
          ' --project ../my-app'
        }
      />
      {withModel && (
        <>
          <p>
            Includes the demo vehicle and its animated parts. Your scene owns the camera and controls.{' '}
            <a href={'./registry/' + m.id + '/model.ts'}>View model source</a>
          </p>
          <Code
            value={`import { createModel } from './open-mechanics/${m.source}/model'

const model = createModel(scene)
// After each simulation step
model.update(controller.state)
// On teardown
model.dispose()`}
          />
        </>
      )}
      <p>
        Run from the repository. Replace <code>../my-app</code> with your project path.{' '}
        <a href="#/docs">Installation guide</a>
      </p>
      <Revisions m={m} data={history} />
      <section ref={panel}>
        <div className="row ref-tabs">
          <button aria-pressed={!show} onClick={() => toggle(false)}>
            Integration example
          </button>
          <button aria-pressed={show} onClick={() => toggle(true)}>
            <CodeXml size={16} /> Source code
          </button>
        </div>
        <Code value={show ? source || 'Loading source…' : m.example} />
        <a
          href={repository ? repository + '/tree/main/' + m.source : './registry/' + m.id + '/index.ts'}
        >
          Open source file <ArrowUpRight size={14} />
        </a>
      </section>
      <h2>Public API</h2>
      <Code value={m.api.join('\n')} />
      <p>{m.lifecycle}</p>
      {m.events.length > 0 && <p>Events · {m.events.join(', ')}</p>}
      <p>Outputs · {m.outputs.join(', ')}</p>
      <h2>Dependencies</h2>
      <div className="tags">
        {deps.map(([name, v]) => (
          <span key={name}>
            {name} {v}
          </span>
        ))}
        <span>{m.runtime ? 'Shared runtime' : 'Standalone'}</span>
      </div>
      <h2>Compatibility</h2>
      <p>{[...m.backends, ...m.devices, ...m.inputs].map(label).join(' · ')}</p>
      <p>{m.compatibility}</p>
      <h2>Known limitations</h2>
      <ul>
        {m.limitations.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      <h2>Credits</h2>
      <p>
        {profile(m.author)}
        {m.contributors.map((h) => (
          <span key={h}> · {profile(h)}</span>
        ))}{' '}
        · {m.license}
      </p>
      {m.assets.map((a) => (
        <p key={a.file}>
          <a href={a.source}>{a.file}</a> · {a.author} · {a.license}
        </p>
      ))}
      <p>
        Release · {label(m.status)} ·{' '}
        {m.verification === 'verified'
          ? 'Unit suite and Chromium demo checks passed'
          : 'Not yet verified'}{' '}
        · <a href={'./registry/' + m.id + '/manifest.json'}>Manifest</a>
      </p>
      <h2>Related modules</h2>
      <div className="related">
        {catalog
          .filter(
            (a) =>
              a !== m &&
              (Object.hasOwn(m.dependencies, a.id) ||
                Object.hasOwn(a.dependencies, m.id) ||
                a.category === m.category ||
                (a.runtime && m.runtime) ||
                (a.capability && a.capability === m.capability)),
          )
          .slice(0, 3)
          .map((a) => (
            <a key={a.id} href={'#/module/' + a.id}>
              <img alt="" loading="lazy" src={'./thumbnails/' + a.id + '.jpg'} />
              {a.name}
            </a>
          ))}
      </div>
    </article>
  )
}
export default function Studio(props: Props) {
  const { catalog, m, playground } = props
  const history = useHistory()
  const id = playground ? 'playground' : m.id
  const available = useMemo(() => {
    const pool = new Set(playground ? movementIds : [m.id])
    for (const i of pool)
      Object.keys(catalog.find((a) => a.id === i)?.dependencies ?? {}).forEach((d) => pool.add(d))
    return [...pool].map((i) => catalog.find((a) => a.id === i)!).filter(Boolean)
  }, [catalog, m, playground])
  const groups = useMemo(
    () => (playground ? available : demoParameterGroups(m, available)),
    [available, m, playground],
  )
  const initial = () => Object.fromEntries(available.map((a) => [a.id, defaults(a)]))
  const [config, set] = useState<Configuration>(initial)
  const [character, wear] = useState<'explorer' | 'capsule'>('explorer')
  const profiles = m.visualProfiles ?? []
  const [style, showStyle] = useState(profiles[0])
  const [error, fail] = useState(''),
    [debug, draw] = useState(false),
    [canDebug, allow] = useState(false)
  const [stats, measure] = useState<Stats>({}),
    [loaded, ready] = useState(false),
    [mounted, init] = useState(false),
    [nativeFull, setNativeFull] = useState(false),
    [expanded, setExpanded] = useState(false)
  const full = nativeFull || expanded
  // Keep a small set of discrete choices within reach when the sidebar is
  // offscreen. Move them rather than duplicating form controls.
  const [stacked, setStacked] = useState(() => matchMedia('(max-width: 860px)').matches)
  useEffect(() => {
    const layout = matchMedia('(max-width: 860px)')
    const sync = () => setStacked(layout.matches)
    layout.addEventListener('change', sync)
    return () => layout.removeEventListener('change', sync)
  }, [])
  const choices = Object.values(m.parameters).filter((p) => p.type === 'select').length
  const quick = !playground && (stacked || full) && choices > 0 && choices <= 3
  const [preview, setPreview] = useState<Demo['replayPreview']>()
  const stopPreview = preview && stats.replay === 'running'
  const iframe = useRef<HTMLIFrameElement>(null),
    stage = useRef<HTMLDivElement>(null),
    fullscreenButton = useRef<HTMLButtonElement>(null),
    scrollPosition = useRef(0),
    file = useRef<HTMLInputElement>(null)
  const send = (data: object) => iframe.current?.contentWindow?.postMessage({ om: 1, ...data }, '*')
  const action = (data: object) => {
    iframe.current?.focus()
    send({ ...data, focus: true })
  }
  const preset = (c: Configuration) =>
    validatePreset(available, {
      schemaVersion: 1,
      modules: available
        .filter((a) => c[a.id])
        .map((a) => ({ id: a.id, version: a.version, parameters: c[a.id] })),
    })
  function update(c: Configuration) {
    try {
      preset(c)
      if (!c[m.id]) throw Error(m.name + ' is required')
      set(c)
      fail('')
    } catch (e) {
      fail(String(e))
    }
  }
  async function toggleFullscreen() {
    const target = stage.current
    if (!target) return
    if (expanded) return setExpanded(false)
    if (document.fullscreenElement === target) {
      try {
        await document.exitFullscreen()
      } catch {
        fail('Use your browser controls to exit fullscreen.')
      }
      return
    }
    if (document.fullscreenEnabled && target.requestFullscreen) {
      try {
        await target.requestFullscreen()
        return
      } catch {
        // Some mobile browsers expose the API but reject non-video elements.
      }
    }
    scrollPosition.current = window.scrollY
    setExpanded(true)
  }
  useLayoutEffect(() => {
    if (!expanded || !stage.current) return
    // Expand in place. Moving the sandbox to a portal would restart the running scene.
    const button = fullscreenButton.current
    const previousHash = location.hash
    const root = document.documentElement
    const previousOverflow = root.style.overflow
    root.style.overflow = 'hidden'
    // Keep Tab and assistive navigation inside the visible controls.
    const hidden: HTMLElement[] = []
    for (
      let node: HTMLElement = stage.current;
      node.parentElement && node !== document.body;
      node = node.parentElement
    ) {
      for (const sibling of node.parentElement.children) {
        if (sibling instanceof HTMLElement && sibling !== node && !sibling.inert) {
          sibling.inert = true
          hidden.push(sibling)
        }
      }
    }
    button?.focus({ preventScroll: true })
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExpanded(false)
    }
    window.addEventListener('keydown', escape)
    return () => {
      window.removeEventListener('keydown', escape)
      for (const sibling of hidden) sibling.inert = false
      root.style.overflow = previousOverflow
      if (location.hash === previousHash) {
        window.scrollTo(0, scrollPosition.current)
        // React restores the previously focused iframe at the end of this commit.
        queueMicrotask(() => button?.focus({ preventScroll: true }))
      }
    }
  }, [expanded])
  useEffect(() => {
    function receive(e: MessageEvent) {
      if (!iframe.current || e.source !== iframe.current.contentWindow || e.data?.om !== 1) return
      if (e.data.exitFullscreen) setExpanded(false)
      if (profiles.includes(e.data.visualProfile)) showStyle(e.data.visualProfile)
      if (e.data.error) fail(String(e.data.error))
      if (e.data.mounted) {
        init(true)
        allow(!!e.data.debuggable)
        const preview = e.data.replayPreview
        if (typeof preview?.label === 'string' && typeof preview.title === 'string') {
          setPreview({ label: preview.label.slice(0, 32), title: preview.title.slice(0, 160) })
        }
        if (!props.code && document.activeElement === document.body && m.inputs.includes('keyboard')) {
          iframe.current.focus({ preventScroll: true })
        }
      }
      if (e.data.ready) ready(true)
      if (e.data.stats && typeof e.data.stats === 'object') measure(e.data.stats)
    }
    const onfull = () => setNativeFull(document.fullscreenElement === stage.current)
    window.addEventListener('message', receive)
    document.addEventListener('fullscreenchange', onfull)
    return () => {
      window.removeEventListener('message', receive)
      document.removeEventListener('fullscreenchange', onfull)
    }
  }, [])
  useEffect(() => {
    if (mounted) send({ config })
  }, [mounted, config])
  useEffect(() => {
    if (mounted) send({ debug })
  }, [mounted, debug])
  useEffect(() => {
    if (mounted) send({ character })
  }, [mounted, character])
  const controls = playground
    ? {
        WASD: 'Move',
        Shift: 'Sprint',
        Space: config['double-jump'] ? 'Jump twice' : 'Jump',
        Drag: 'Orbit',
        ...(config['wall-climb'] ? { 'E + W': 'Climb / mantle' } : {}),
        ...(config['rope-swing'] ? { Q: 'Hold to swing', 'R / F': 'Reel' } : {}),
        ...(config.swimming ? { C: 'Dive', 'Space ↑': 'Surface' } : {}),
      }
    : m.controls
  return (
    <>
      <a href="#/" className="back">
        <ArrowLeft size={15} />
        Explore modules
      </a>
      <div className="title">
        <h1>
          {playground ? 'Playground' : m.name}
          {!playground && <Verified m={m} />}
        </h1>
        {playground ? (
          <div className="row">
            <button onClick={() => file.current?.click()}>
              <Upload size={16} />
              Import
            </button>
            <input
              type="file"
              hidden
              ref={file}
              accept=".json"
              onChange={async (e) => {
                const f = e.target.files?.[0]
                e.target.value = ''
                if (!f) return
                try {
                  if (f.size > 65536) throw Error('Preset exceeds 64 KiB')
                  const result = validatePreset(available, JSON.parse(await f.text()))
                  if ('revision' in result && result.revision && result.revision !== history?.head)
                    throw Error(
                      'Preset targets a different Git revision. Use the CLI with --config to restore its original sources.',
                    )
                  update(Object.fromEntries(result.modules.map((a) => [a.id, a.parameters])))
                } catch (e) {
                  fail(String(e))
                }
              }}
            />
            <button
              className="primary"
              onClick={() =>
                download('playground.json', {
                  ...preset(config),
                  ...(history?.head ? { revision: history.head } : {}),
                })
              }
            >
              <Download size={16} />
              Export preset
            </button>
          </div>
        ) : (
          <div className="row meta">
            <span className="version">
              v{m.version} · {label(m.status)}
            </span>
            <button
              className="bare"
              onClick={() => {
                const panel = document.querySelector<HTMLDetailsElement>('#revisions')
                if (panel) {
                  panel.open = true
                  panel.scrollIntoView({ block: 'start' })
                  panel.querySelector('summary')?.focus({ preventScroll: true })
                }
              }}
            >
              <History size={16} />
              History
            </button>
          </div>
        )}
      </div>
      <p className="intro">
        {playground
          ? 'Combine movement modules on one course. Click the scene to take control.'
          : m.description}
      </p>
      {error && (
        <div role="alert" className="alert">
          {error}
          <button className="bare" onClick={() => fail('')}>
            Dismiss
          </button>
        </div>
      )}
      <div className="workspace">
        <div className="left">
          <div className={expanded ? 'stage expanded' : 'stage'} ref={stage}>
            {profiles.length > 1 && (
              <div className="style-switch" role="group" aria-label="Visual style">
                {profiles.map((id) => (
                  <button
                    key={id}
                    type="button"
                    disabled={!mounted}
                    aria-pressed={style === id}
                    onPointerDown={(event) => event.preventDefault()}
                    onClick={() => {
                      if (style !== id) send({ visualProfile: id })
                    }}
                  >
                    {id === '3d-stylized' ? <Palette size={15} /> : <Box size={15} />}
                    {visualProfileLabels[id]}
                  </button>
                ))}
              </div>
            )}
            <div className="view">
              <iframe
                src={'./demo.html?module=' + id}
                title={playground ? 'Playground' : m.name + ' demo'}
                allow="gamepad *"
                sandbox="allow-scripts"
                ref={iframe}
              />
              {!loaded && !error && <div className="loader">Loading scene…</div>}
            </div>
            <div className="bar">
              <div className="readout">
                <Activity size={15} />
                {Number(stats.fps) || '–'} FPS{' '}
                <span>{String((stopPreview && stats.phase) || stats.mode || stats.backend || '')}</span>
              </div>
              {quick && fields(m, config, update, 'quick')}
              {(preview || playground) && (
                <button
                  title={
                    stopPreview
                      ? 'Stop preview and reset'
                      : (preview?.title ?? 'Play course with current settings')
                  }
                  className="replay"
                  onClick={() => action(stopPreview ? { reset: true } : { replay: true })}
                >
                  {stopPreview ? <Square size={12} fill="currentColor" /> : <Play size={14} />}
                  {stopPreview
                    ? 'Stop preview'
                    : (preview?.label ?? (stats.replay === 'running' ? 'Restart tour' : 'Play route'))}
                </button>
              )}
              {canDebug && (
                <button
                  className="bare"
                  aria-label="Debug"
                  aria-pressed={debug}
                  title="Debug"
                  onClick={() => draw(!debug)}
                >
                  <Box size={17} />
                  <span>Debug</span>
                </button>
              )}
              <button
                className="bare"
                aria-label="Reset simulation"
                title="Reset simulation"
                onClick={() => action({ reset: true })}
              >
                <RotateCcw size={16} />
                <span>Reset</span>
              </button>
              <button
                ref={fullscreenButton}
                className="bare"
                aria-label={full ? 'Exit fullscreen' : 'Fullscreen'}
                title={full ? 'Exit fullscreen' : 'Fullscreen'}
                onClick={toggleFullscreen}
              >
                {full ? (
                  <>
                    <Minimize size={18} /> Exit
                  </>
                ) : (
                  <Maximize size={18} />
                )}
              </button>
            </div>
          </div>
          {debug && (
            <div className="stats">
              {Object.entries(stats).map(([key, v]) => (
                <span key={key}>
                  {key} {String(v ?? '–').slice(0, 140)}
                </span>
              ))}
            </div>
          )}
          <Instructions controls={controls} />
          {playground && (
            <div className="prose">
              <h2>Cross the course</h2>
              <p>
                Run towards the orange flags and jump twice. Hold E and W at the marked wall. From the
                upper platform, hold Q to catch the gold ring. Release over the channel and swim forward.
                Hold E and W to climb out.
              </p>
              <p>
                Play route uses your current settings. The route is tuned for all five modules at their
                defaults. Move to take over.
              </p>
              <h2>Recreate the combination</h2>
              <Code value="npm run om -- add --config ./playground.json --project ../my-app" />
              <p>
                Only modules with a compatible controller adapter appear here. Water rendering and
                skateboarding have separate demos. <a href="#/docs">Read the integration guide</a>
              </p>
            </div>
          )}
          {!playground && <Reference {...props} history={history} />}
        </div>
        <aside>
          <div className="aside-head">
            <SlidersHorizontal size={17} />
            {playground ? 'Modules' : 'Parameters'}
            <button
              className="bare"
              onClick={() =>
                update(
                  Object.fromEntries(
                    available.filter((a) => config[a.id]).map((a) => [a.id, defaults(a)]),
                  ),
                )
              }
            >
              Reset defaults
            </button>
          </div>
          {movementIds.includes(id) || playground ? (
            <label className="character">
              Character
              <select
                aria-label="Character"
                value={character}
                onChange={(e) => wear(e.target.value as typeof character)}
              >
                <option value="explorer">Explorer</option>
                <option value="capsule">Capsule rig</option>
              </select>
            </label>
          ) : null}
          <div className="scroll">
            {groups.map((a) =>
              playground || a !== m ? (
                <details key={a.id}>
                  <summary>
                    {a.name}
                    {a === m ? (
                      <small>Required</small>
                    ) : playground ? (
                      <input
                        aria-label={'Enable ' + a.name}
                        type="checkbox"
                        checked={!!config[a.id]}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) => {
                          const next = { ...config }
                          if (e.target.checked) next[a.id] = defaults(a)
                          else delete next[a.id]
                          update(next)
                        }}
                      />
                    ) : null}
                  </summary>
                  {config[a.id] ? (
                    fields(a, config, update)
                  ) : (
                    <p className="disabled">Enable this module to edit its settings.</p>
                  )}
                </details>
              ) : (
                <div key={a.id}>{fields(a, config, update, quick ? 'remaining' : 'all')}</div>
              ),
            )}
          </div>
        </aside>
      </div>
    </>
  )
}
