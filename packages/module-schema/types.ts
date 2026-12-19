/** Wire format v1. See schema.json for length bounds and required properties. */
export type Parameter =
  | {
      type: 'number'
      label: string
      unit: string
      min: number
      max: number
      step: number
      integer?: boolean
      default: number
    }
  | { type: 'boolean'; label: string; default: boolean }
  | { type: 'color'; label: string; default: string }
  | { type: 'select'; label: string; default: string; options: string[] }

export type Values = Record<string, number | string | boolean>

export interface Asset {
  file: string
  author: string
  license: 'CC0-1.0' | 'CC-BY-4.0' | 'MIT' | 'OFL-1.1'
  source: string
}

export interface Manifest {
  schemaVersion: 1
  id: string
  name: string
  version: string
  category: string
  capability?: string
  tags: string[]
  description: string
  author: string
  contributors: string[]
  license: 'MIT'
  assets: Asset[]
  dependencies: Record<string, string>
  peers: Record<string, string>
  conflicts?: string[]
  runtime: boolean
  backends: ('webgl2' | 'webgpu')[]
  devices: ('desktop' | 'mobile' | 'tablet' | 'xr')[]
  inputs: ('keyboard' | 'mouse' | 'gamepad' | 'touch' | 'pointer' | 'xr')[]
  api: string[]
  parameters: Record<string, Parameter>
  lifecycle: string
  events: string[]
  outputs: string[]
  controls: Record<string, string>
  limitations: string[]
  compatibility: string
  status: 'experimental' | 'beta' | 'stable'
}

export type CatalogEntry = Manifest & {
  source: string
  demo: string
  tests: string
  example: string
  verification: 'unverified' | 'verified'
}

export interface Preset {
  schemaVersion: 1
  revision?: string
  modules: { id: string; version: string; parameters: Values }[]
}
