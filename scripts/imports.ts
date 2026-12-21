import { readFileSync } from 'node:fs'
import { join, posix } from 'node:path'
import { parseSync } from 'vite'
import { folder, installableFiles } from '../packages/module-schema/catalog'
import type { Manifest } from '../packages/module-schema/types'
import { resolveModules } from '../packages/module-schema/validate'

/** Check the paths that a consumer actually receives, including type-only imports and re-exports. */
export function validateImports(root: string, catalog: Manifest[]) {
  for (const manifest of catalog) {
    const selected = resolveModules(catalog, [manifest.id])
    const files = new Set(installableFiles(root, selected))
    const peers = new Set(selected.flatMap((m) => Object.keys(m.peers)))
    const own = folder(manifest) + '/'
    // Check the optional model too. The controller and example must work without it.
    const models = manifest.referenceModel ? [own + 'model.ts'] : []
    for (const path of [...files, own + 'example.ts', ...models]) {
      if (!path.endsWith('.ts')) continue
      if (path.startsWith('modules/') && !path.startsWith(own)) continue
      const core = path.startsWith('packages/core/')
      const parsed = parseSync(path, readFileSync(join(root, path), 'utf8'))
      if (parsed.errors.length) throw new Error(`${path}: ${parsed.errors[0].message}`)
      if (parsed.module.dynamicImports.length) {
        throw new Error(
          `${path}: use static imports for reusable code and lazy load at the demo boundary`,
        )
      }
      const specifiers = [
        ...parsed.module.staticImports.map((item) => item.moduleRequest.value),
        ...parsed.module.staticExports.flatMap((item) =>
          item.entries.flatMap((entry) => (entry.moduleRequest ? [entry.moduleRequest.value] : [])),
        ),
      ]
      for (const spec of specifiers) {
        if (spec.startsWith('./') || spec.startsWith('../')) {
          const target = posix.join(posix.dirname(path), spec)
          const valid = [target, target + '.ts', target + '/index.ts'].some((file) => files.has(file))
          const importingCore = target.startsWith('packages/core/')
          if (!valid || (core && !importingCore) || (!core && importingCore && !manifest.runtime)) {
            throw new Error(`${path}: ${spec} is outside the installed files for ${manifest.id}`)
          }
        } else {
          const name = spec.startsWith('three/') ? 'three' : spec
          if (spec.includes('..') || !(core ? peers.has(name) : Object.hasOwn(manifest.peers, name))) {
            throw new Error(`${path}: undeclared peer ${name} in ${manifest.id}`)
          }
        }
      }
    }
  }
}
