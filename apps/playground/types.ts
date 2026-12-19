export type Values = Record<string, number | boolean | string>
export type Configuration = Record<string, Values>
export interface Demo {
  /** Apply all enabled modules without resetting the world. */
  configure(config: Configuration): void
  reset(): void
  replay?(): void
  character?(id: 'explorer' | 'capsule'): void
  dispose(): void
  debug?(visible: boolean): void
  stats?(): Record<string, number | string | boolean>
}
export interface Context {
  canvas: HTMLCanvasElement
  /** Overlay for touch controls etc. */
  overlay: HTMLDivElement
  config: Configuration
  /** True when generating a thumbnail. Use a representative camera and real scene. */
  capture: boolean
  /** Call after each rendered frame. */
  frame(): void
}
export type Mount = (ctx: Context) => Promise<Demo> | Demo
