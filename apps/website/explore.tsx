import { useState, useEffect, useLayoutEffect, useRef } from 'react'
import {
  ChevronLeft,
  ChevronRight,
  Play,
  CodeXml,
  LayoutGrid,
  List,
  Search,
  SlidersHorizontal,
  X,
  Layers3,
  ChevronDown,
  ArrowUpRight,
  Box,
} from 'lucide-react'
import { Category, displayAuthor, label, Verified, type Entry } from './common'
import { visualProfileLabels } from '../../packages/module-schema/types'

// A curated order is optional. New entries are surfaced without updating this list.
const highlights = ['third-person', 'realistic-water', 'skateboard', 'rope-swing']
const order = [
  'rope-swing',
  'stylized-water',
  'double-jump',
  'third-person',
  'skateboard',
  'wall-climb',
  'realistic-water',
  'swimming',
]
function Hero({ catalog }: { catalog: Entry[] }) {
  const [index, set] = useState(0)
  const items = highlights.flatMap((id) => catalog.filter((m) => m.id === id))
  if (!items.length) return null
  const m = items[index]
  const href = '#/module/' + m.id
  const slide = (n: number) => set((index + n + items.length) % items.length)
  return (
    <section className="hero" aria-label="Featured modules" aria-roledescription="carousel">
      <img
        className="scene"
        key={m.id}
        src={'./thumbnails/' + (m.id === 'third-person' ? 'hero' : m.id) + '.jpg'}
        alt=""
      />
      <div className="shade" />
      <div className="hero-content">
        <span className="eyebrow">
          <Layers3 size={16} /> Featured module
        </span>
        <h1 aria-live="polite">{m.name}</h1>
        <p>{m.description}</p>
        <div className="row">
          <a className="button primary" href={href}>
            <Play size={16} fill="currentColor" />
            Play demo
          </a>
          <a className="button glass" href={href + '/code'}>
            <CodeXml size={18} />
            View code
          </a>
        </div>
      </div>
      <div className="slider">
        <span className="dots">
          {items.map((it, i) => (
            <button
              type="button"
              key={it.id}
              aria-label={'Feature ' + it.name}
              aria-pressed={index === i}
              onClick={() => set(i)}
            />
          ))}
        </span>
        <button aria-label="Previous feature" onClick={() => slide(-1)}>
          <ChevronLeft size={18} />
        </button>
        <button aria-label="Next feature" onClick={() => slide(1)}>
          <ChevronRight size={18} />
        </button>
      </div>
    </section>
  )
}
function Card({ m }: { m: Entry }) {
  const [broken, setBroken] = useState(false)
  return (
    <a href={'#/module/' + m.id} className="card">
      <div className="preview">
        {broken ? (
          <Box size={40} />
        ) : (
          <img
            loading="lazy"
            src={'./thumbnails/' + m.id + '.jpg'}
            alt=""
            onError={() => setBroken(true)}
          />
        )}
        <span className="badge">
          <Category name={m.category} />
        </span>
        <span className="play">
          <Play size={14} fill="currentColor" />
        </span>
      </div>
      <div className="summary">
        <div className="row">
          <h3>{m.name}</h3>
          <Verified m={m} />
          <span className="version">v{m.version}</span>
        </div>
        <p>{m.description}</p>
        <div className="tags">
          {m.tags.slice(0, 3).map((tag) => (
            <span key={tag}>{tag}</span>
          ))}
        </div>
        <div className="credit">
          {[displayAuthor(m.author), ...m.contributors].join(', ')}
          <ArrowUpRight size={15} />
        </div>
      </div>
    </a>
  )
}
const empty = {
  visualProfiles: '',
  backends: '',
  devices: '',
  inputs: '',
  tags: '',
  runtime: '',
  verification: '',
}
type Filters = typeof empty
const names = {
  visualProfiles: 'Visual style',
  backends: 'Backend',
  devices: 'Device',
  inputs: 'Input',
  tags: 'Tag',
  runtime: 'Integration',
  verification: 'Checks',
}
export function Explore({ catalog, category }: { catalog: Entry[]; category?: string }) {
  const [q, search] = useState(''),
    [list, view] = useState(false),
    [filters, change] = useState<Filters>(empty),
    [show, toggle] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const library = useRef<HTMLDivElement>(null)
  const categories = [...new Set(catalog.map((m) => m.category))].sort()
  const cat = category && categories.includes(category) ? category : 'all'
  // Direct links land at the library. Switching categories in place preserves scroll and filters.
  useLayoutEffect(() => {
    if (cat !== 'all') library.current?.scrollIntoView()
  }, [])
  function selectCategory(name: string) {
    if (cat !== name) location.hash = name === 'all' ? '#/' : '#/explore/' + name
  }
  const entries = [...catalog].sort((a, b) =>
    cat === 'all'
      ? (order.indexOf(a.id) + 1 || 99) - (order.indexOf(b.id) + 1 || 99)
      : a.name.localeCompare(b.name, 'en') || a.id.localeCompare(b.id, 'en'),
  )
  function choices(m: Entry, k: keyof Filters): string[] {
    if (k === 'visualProfiles') return m.visualProfiles ?? []
    if (k === 'runtime') return [m.runtime ? 'shared-runtime' : 'standalone']
    if (k === 'verification') return [m.verification]
    return m[k]
  }
  function filterOptions(k: keyof Filters): [string, string][] {
    const available = new Set(entries.flatMap((m) => choices(m, k)))
    if (k === 'visualProfiles')
      return Object.entries(visualProfileLabels).filter(([id]) => available.has(id))
    return [...available].sort().map((v) => [v, label(v)])
  }
  const keys = (Object.keys(empty) as (keyof Filters)[]).filter(
    (k) => k !== 'visualProfiles' || entries.some((m) => m.visualProfiles?.length),
  )
  const count = Object.values(filters).filter(Boolean).length
  const results = entries.filter((m) => {
    if (cat !== 'all' && m.category !== cat) return false
    if (!keys.every((k) => !filters[k] || choices(m, k).includes(filters[k]))) return false
    const text = [
      m.name,
      m.id,
      m.category,
      m.description,
      m.author,
      displayAuthor(m.author),
      ...m.contributors,
      m.capability,
      ...m.tags,
      ...(m.visualProfiles ?? []).flatMap((id) => [id, visualProfileLabels[id]]),
      ...m.backends,
      ...m.inputs,
      ...Object.keys(m.peers),
    ]
      .join(' ')
      .toLowerCase()
    return q
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .every((word) => text.includes(word))
  })
  function clear() {
    search('')
    selectCategory('all')
    change(empty)
  }
  useEffect(() => {
    function focus(e: KeyboardEvent) {
      if (e.key === '/' && document.activeElement !== input.current) {
        e.preventDefault()
        input.current?.focus()
      }
    }
    addEventListener('keydown', focus)
    return () => removeEventListener('keydown', focus)
  }, [])
  return (
    <>
      <Hero catalog={catalog} />
      <div className="library" ref={library}>
        <div className="tools">
          <h2>
            Module library{' '}
            <span className="count" aria-live="polite">
              {results.length}
            </span>
          </h2>
          <div className="options">
            <label className="search">
              <Search size={17} />
              <input
                type="search"
                ref={input}
                placeholder="Search modules…"
                aria-label="Search modules"
                value={q}
                onChange={(e) => search(e.target.value)}
              />
              {!q && <kbd>/</kbd>}
            </label>
            <button
              className="filter"
              aria-expanded={show}
              aria-controls="filters"
              onClick={() => toggle(!show)}
            >
              <SlidersHorizontal size={16} />
              Filters{count > 0 ? ' (' + count + ')' : null}
            </button>
            <div className="switch">
              <button aria-label="Grid view" aria-pressed={!list} onClick={() => view(false)}>
                <LayoutGrid size={17} />
              </button>
              <button aria-label="List view" aria-pressed={list} onClick={() => view(true)}>
                <List size={19} />
              </button>
            </div>
          </div>
        </div>
        <div className="categories" role="group" aria-label="Module categories">
          {['all', ...categories].map((name) => (
            <button key={name} aria-pressed={cat === name} onClick={() => selectCategory(name)}>
              <Category name={name} />
            </button>
          ))}
        </div>
        {show && (
          <div className="filter-panel" id="filters">
            {keys.map((k) => (
              <label key={k}>
                {names[k]}
                <span>
                  <select
                    aria-label={names[k]}
                    value={filters[k]}
                    onChange={(e) => change({ ...filters, [k]: e.target.value })}
                  >
                    <option value="">Any</option>
                    {filterOptions(k).map(([v, text]) => (
                      <option key={v} value={v}>
                        {text}
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={14} />
                </span>
              </label>
            ))}
            <button onClick={clear} className="bare">
              Clear filters
            </button>
          </div>
        )}
        <div className={'cards' + (list ? ' list' : '')}>
          {results.map((m) => (
            <Card m={m} key={m.id} />
          ))}
        </div>
        {!results.length && (
          <section className="empty">
            <Search />
            <h3>No matching modules</h3>
            <button onClick={clear}>
              <X size={16} />
              Clear search and filters
            </button>
          </section>
        )}
      </div>
    </>
  )
}
