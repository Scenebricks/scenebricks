import type { VisualProfile } from '../../packages/module-schema/types'

export type { VisualProfile }
export type Values = Record<string, number | boolean | string>
export type Configuration = Record<string, Values>
export interface Demo {
  /** Apply all enabled modules without resetting the world. */
  configure(config: Configuration): void
  reset(): void
  /** Advertise an optional preview in the studio toolbar. Reset cancels playback. */
  replayPreview?: { label: string; title: string }
  replay?(): void
  character?(id: 'explorer' | 'capsule'): void
  /** Swap only the scene presentation. Keep simulation, camera and input intact. */
  setVisualProfile?(profile: VisualProfile): void
  dispose(): void
  debug?(visible: boolean): void
  stats?(): Record<string, number | string | boolean | null>
}
export interface Context {
  canvas: HTMLCanvasElement
  /** Overlay for touch controls etc. */
  overlay: HTMLDivElement
  config: Configuration
  visualProfile?: VisualProfile
  /** True when generating a thumbnail. Use a representative camera and real scene. */
  capture: boolean
  /** Call after each rendered frame. Request a stats refresh for brief state transitions. */
  frame(refreshStats?: boolean): void
}
export type Mount = (ctx: Context) => Promise<Demo> | Demo
