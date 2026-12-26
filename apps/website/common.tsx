import { useState } from 'react'
import { BadgeCheck, Check, Copy, Box, PersonStanding, Mountain, Waves, Car, Boxes } from 'lucide-react'
import type { CatalogEntry } from '../../packages/module-schema/types'
export type Entry = CatalogEntry
export const repository = import.meta.env.VITE_REPOSITORY as string | undefined
export const label = (s: string) =>
  s === 'webgl2'
    ? 'WebGL 2'
    : s === 'webgpu'
      ? 'WebGPU'
      : s.replace(/(^|-)\w/g, (c) => ' ' + c.slice(-1).toUpperCase()).trim()
export function Category({ name }: { name: string }) {
  const Icon =
    { movement: PersonStanding, water: Waves, traversal: Mountain, vehicles: Car, all: Boxes }[name] ??
    Box
  return (
    <>
      <Icon size={16} />
      {name === 'all' ? 'All modules' : label(name)}
    </>
  )
}
export function Verified({ m }: { m: Entry }) {
  return m.verification === 'verified' ? (
    <span
      className="verified"
      title="Unit suite and Chromium demo checks passed. Experimental release."
      aria-label="Verified in tests"
    >
      <BadgeCheck size={17} />
    </span>
  ) : null
}
export function CopyButton({ value }: { value: string }) {
  const [state, set] = useState('')
  return (
    <button
      className="bare copy"
      title="Copy to clipboard"
      aria-label="Copy to clipboard"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value)
          set('Copied')
        } catch {
          set('Select text to copy')
        }
        setTimeout(() => set(''), 2200)
      }}
    >
      {state === 'Copied' ? <Check size={16} /> : <Copy size={16} />}
      <span role="status">{state}</span>
    </button>
  )
}
export function Code({ value }: { value: string }) {
  return (
    <div className="code">
      <pre>{value}</pre>
      <CopyButton value={value} />
    </div>
  )
}
// Preserve v1 source credits and lock hashes across the project rename.
export function displayAuthor(handle: string) {
  return handle === 'Open Mechanics Contributors' ? 'SceneBricks Contributors' : handle
}
export function profile(handle: string) {
  const author = displayAuthor(handle)
  return author === 'SceneBricks Contributors' ? (
    author
  ) : (
    <a key={handle} href={'https://github.com/' + encodeURIComponent(handle.replace(/^@/, ''))}>
      @{handle.replace(/^@/, '')}
    </a>
  )
}
export function download(name: string, data: unknown) {
  const a = document.createElement('a')
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2) + '\n'], { type: 'application/json' }),
  )
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
