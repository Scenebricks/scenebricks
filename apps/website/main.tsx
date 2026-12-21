import { createRoot } from 'react-dom/client'
import { useEffect, useState, lazy, Suspense } from 'react'
import { ArrowUpRight, Menu, X } from 'lucide-react'
import { Explore } from './explore'
import { repository, type Entry } from './common'
import './theme.css'

const Studio = lazy(() => import('./studio'))
const Guide = lazy(() => import('./guide'))
const nav = [
  ['explore', 'Explore'],
  ['playground', 'Playground'],
  ['docs', 'Documentation'],
  ['contribute', 'Contribute'],
]
function Header({ section }: { section: string }) {
  const [menu, show] = useState(false)
  const close = () => show(false)
  return (
    <header>
      <div className="wrap top">
        <a className="brand" href="#/" onClick={close}>
          <img width="33" height="35" src="./mark.svg" alt="" />
          Open Mechanics
        </a>
        <nav className={menu ? 'visible' : ''}>
          {nav.map(([key, name]) => (
            <a
              key={key}
              onClick={close}
              aria-current={section === key ? 'page' : undefined}
              href={key === 'explore' ? '#/' : '#/' + key}
            >
              {name}
            </a>
          ))}
        </nav>
        <a className="github button" href={repository ?? '#/github'} onClick={close}>
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="currentColor">
            <path d="M12 .9a11.3 11.3 0 0 0-3.57 22c.56.11.77-.24.77-.54v-2.13c-3.14.68-3.8-1.34-3.8-1.34-.52-1.3-1.26-1.65-1.26-1.65-1.03-.7.08-.69.08-.69 1.13.08 1.73 1.17 1.73 1.17 1.01 1.73 2.64 1.23 3.29.94.1-.73.4-1.23.72-1.52-2.51-.28-5.15-1.25-5.15-5.59 0-1.23.44-2.24 1.17-3.04-.12-.29-.51-1.44.11-3 0 0 .95-.3 3.11 1.16a10.7 10.7 0 0 1 5.66 0c2.16-1.46 3.11-1.16 3.11-1.16.62 1.56.23 2.71.11 3 .73.8 1.17 1.81 1.17 3.04 0 4.35-2.65 5.31-5.17 5.59.4.35.77 1.04.77 2.1v3.12c0 .3.2.65.78.54A11.3 11.3 0 0 0 12 .9Z" />
          </svg>
          GitHub <ArrowUpRight size={15} />
        </a>
        <button
          className="bare hamburger"
          aria-label="Navigation menu"
          aria-expanded={menu}
          onClick={() => show(!menu)}
        >
          {menu ? <X /> : <Menu />}
        </button>
      </div>
    </header>
  )
}
function parseRoute(hash: string) {
  const [section, id, tab] = hash.replace(/^#\/?/, '').split('/')
  return { section: section || 'explore', id, tab }
}
function App() {
  const [hash, route] = useState(location.hash)
  const [catalog, set] = useState<Entry[]>([])
  const [error, fail] = useState('')
  useEffect(() => {
    const onhash = (event: HashChangeEvent) => {
      route(location.hash)
      const previous = parseRoute(new URL(event.oldURL).hash).section
      if (previous !== 'explore' || parseRoute(location.hash).section !== 'explore')
        window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', onhash)
    fetch('./registry/index.json')
      .then((r) => {
        if (!r.ok) throw Error(r.statusText)
        return r.json()
      })
      .then(set)
      .catch(() => fail('Registry unavailable. Run npm run registry in the project root.'))
    return () => removeEventListener('hashchange', onhash)
  }, [])
  const { section, id, tab } = parseRoute(hash)
  const selected =
    section === 'module' || section === 'playground'
      ? catalog.find((m) => m.id === (section === 'playground' ? 'third-person' : id))
      : undefined
  useEffect(() => {
    document.title =
      (selected && section === 'module'
        ? selected.name
        : nav.find((n) => n[0] === section)?.[1] || 'Explore') + ' · Open Mechanics'
  }, [section, selected])
  return (
    <>
      <a
        href="#main"
        className="skip"
        onClick={(e) => {
          e.preventDefault()
          document.getElementById('main')?.focus()
        }}
      >
        Skip to content
      </a>
      <Header section={section === 'module' ? 'explore' : section} />
      <main id="main" className="wrap" tabIndex={-1}>
        <Suspense fallback={<p>Loading…</p>}>
          {error ? (
            <p role="alert">{error}</p>
          ) : !catalog.length ? (
            <p>Loading modules…</p>
          ) : selected ? (
            <Studio
              key={section + selected.id}
              m={selected}
              catalog={catalog}
              playground={section === 'playground'}
              code={tab === 'code'}
            />
          ) : section === 'explore' ? (
            <Explore catalog={catalog} category={id} />
          ) : (
            <Guide page={section} />
          )}
        </Suspense>
      </main>
      <footer className="wrap">
        <span>Open Mechanics · MIT License</span>
        <a href="./registry/index.json">Registry JSON</a>
        <a href="./registry/THIRD_PARTY_NOTICES.txt">Licenses</a>
        <a href="#/contribute">Contribute</a>
      </footer>
    </>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
