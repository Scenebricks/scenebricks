import { movementIds } from './supported'
import type { Demo, Mount, Configuration } from './types'
import type { Manifest } from '../../packages/module-schema/types'
import { defaults, validatePreset } from '../../packages/module-schema/config'

const demos = import.meta.glob<{ default: Mount }>('../../modules/*/*/demo.ts')
const manifests = Object.values(
  import.meta.glob<Manifest>('../../modules/*/*/manifest.json', { eager: true, import: 'default' }),
)
const canvas = document.querySelector('canvas')!
const overlay = document.querySelector<HTMLDivElement>('#overlay')!
const message = document.querySelector<HTMLDivElement>('#status')!
const query = new URLSearchParams(location.search)
const id = query.get('module') ?? 'third-person'
const capture = query.has('capture')
const send = (data: object) => {
  if (window.parent !== window) window.parent.postMessage({ om: 1, ...data }, '*')
}
addEventListener('keydown', (event) => {
  if (event.key === 'Escape') send({ exitFullscreen: true })
})
let instance: Demo | undefined
let frames = 0,
  since = performance.now(),
  fps = 0
function frame(refreshStats = false) {
  if (!canvas.dataset.ready) {
    canvas.dataset.ready = 'true'
    message.hidden = true
    send({ ready: true })
  }
  frames++
  const now = performance.now()
  const sample = now - since >= 500 || capture
  if (sample) {
    fps = Math.round((frames * 1000) / (now - since))
    frames = 0
    since = now
  }
  if (sample || refreshStats) {
    const stats = { fps, ...instance?.stats?.() }
    canvas.dataset.stats = JSON.stringify(stats)
    send({ stats })
  }
}
function fail(error: unknown) {
  message.hidden = false
  message.textContent = String(error)
  send({ error: String(error) })
}
async function boot() {
  const picked: Manifest[] = []
  function include(key: string) {
    if (picked.some((m) => m.id === key)) return
    const m = manifests.find((m) => m.id === key)
    if (!m) throw Error('Unknown module ' + key)
    picked.push(m)
    Object.keys(m.dependencies).forEach(include)
  }
  include(id === 'playground' ? 'third-person' : id)
  if (id === 'playground') for (const mid of movementIds) include(mid)
  const main = picked[0]
  const path = Object.keys(demos).find((key) => key.endsWith('/' + main.id + '/demo.ts'))
  if (!path) throw Error('Missing demo')
  const config = Object.fromEntries(picked.map((m) => [m.id, defaults(m)]))
  const mount = (await demos[path]()).default
  const profiles = main.visualProfiles ?? []
  const visualProfile = profiles[0]
  instance = await mount({ canvas, overlay, config, capture, frame, visualProfile })
  if (profiles.length > 1 && !instance.setVisualProfile) {
    instance.dispose()
    throw Error('Multiple visual styles require setVisualProfile() in the demo.')
  }
  addEventListener('message', (e) => {
    if (e.source !== parent || e.data?.om !== 1) return
    try {
      if (e.data.config) {
        const update: Configuration = e.data.config
        const preset = validatePreset(picked, {
          schemaVersion: 1,
          modules: Object.entries(update).map(([id, parameters]) => ({
            id,
            version: picked.find((m) => m.id === id)?.version,
            parameters,
          })),
        })
        if (!preset.modules.some((m) => m.id === main.id)) throw Error('The main module is required')
        instance!.configure(Object.fromEntries(preset.modules.map((m) => [m.id, m.parameters])))
      }
      if (e.data.reset) instance!.reset()
      if (e.data.visualProfile !== undefined) {
        const profile = profiles.find((value) => value === e.data.visualProfile)
        if (!profile || !instance!.setVisualProfile) throw Error('Unsupported visual style')
        instance!.setVisualProfile(profile)
        send({ visualProfile: profile })
      }
      if (e.data.character === 'explorer' || e.data.character === 'capsule')
        instance!.character?.(e.data.character)
      if (e.data.replay) instance!.replay?.()
      if (typeof e.data.debug === 'boolean') instance!.debug?.(e.data.debug)
      if (e.data.focus) canvas.focus({ preventScroll: true })
    } catch (e) {
      fail(e)
    }
  })
  send({
    mounted: true,
    visualProfile,
    debuggable: !!instance.debug,
    replayPreview: instance.replay && instance.replayPreview,
  })
  addEventListener('pagehide', () => instance?.dispose(), { once: true })
}
boot().catch(fail)
