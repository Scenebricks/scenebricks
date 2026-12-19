import { realpathSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { asEntry, discover, readJson } from '../module-schema/catalog'
import { resolveModules } from '../module-schema/validate'
import { install } from './install'
import { scaffold } from './scaffold'

const usage = `Open Mechanics · local CLI
  npm run om -- list [--json]
  npm run om -- search <term> [--json]
  npm run om -- info <id[@version]>
  npm run om -- init --project ../app [--dry-run]
  npm run om -- add <id[@version]> ... --project ../app [--dry-run]
  npm run om -- add --config ./playground.json --project ../app [--dry-run]
  npm run om -- check [--project ../app]
  npm run om -- create-module <id> [--category utility] [--author github-login] [--dry-run]`

function main() {
  const {
    values,
    positionals: [command, ...args],
  } = parseArgs({
    options: {
      project: { type: 'string' },
      'dry-run': { type: 'boolean' },
      config: { type: 'string' },
      json: { type: 'boolean' },
      help: { type: 'boolean', short: 'h' },
      author: { type: 'string' },
      category: { type: 'string' },
    },
    allowPositionals: true,
  })
  if (!command || command === 'help' || values.help) return console.log(usage)
  const root = resolve(import.meta.dirname, '../..')
  const dest = resolve(values.project ?? '.')
  const project = existsSync(dest) ? realpathSync(dest) : dest
  const dryRun = values['dry-run'] ?? false
  if (command === 'create-module') {
    if (args.length !== 1) throw new Error('Provide one module ID.\n' + usage)
    const plan = scaffold(root, project, args[0], values.category, values.author)
    if (
      existsSync(resolve(project, 'modules')) &&
      discover(project, true).some((m) => m.id === args[0])
    ) {
      throw new Error('This module ID is already in the registry')
    }
    plan.apply(console.log, dryRun)
    if (!dryRun)
      console.log(
        'Replace the rotation example, set author and attribution, then run npm run registry and npm test.',
      )
    return
  }
  if (command === 'check' && !values.project && project === root) {
    if (args.length) throw new Error(usage)
    const catalog = discover(root)
    return console.log(`Validated ${catalog.length} manifests, file contracts and dependencies.`)
  }
  const catalog = discover(root, true)
  if (command === 'list' || command === 'search') {
    if ((command === 'list') === Boolean(args.length)) throw new Error(usage)
    const query = args.join(' ').trim().toLowerCase()
    const matches = catalog.filter((m) =>
      [m.id, m.name, m.description, m.category, m.capability, ...m.tags]
        .join(' ')
        .toLowerCase()
        .includes(query),
    )
    if (values.json) return console.log(JSON.stringify(matches, null, 2))
    for (const m of matches) console.log(`${m.id}@${m.version} [${m.category}] ${m.description}`)
    if (!matches.length) console.log('No matching modules. Run list to browse the registry.')
    return
  }
  if (command === 'info') {
    if (args.length !== 1) throw new Error(usage)
    const m = resolveModules(catalog, args).at(-1)!
    return console.log(JSON.stringify(asEntry(root, m), null, 2))
  }
  if (
    !['init', 'add', 'check'].includes(command) ||
    (command !== 'add' && (args.length || values.config)) ||
    (command === 'add' && Boolean(args.length) === Boolean(values.config))
  )
    throw new Error(usage)
  if (project === root) throw new Error('Choose a consumer project with --project ../app')
  install(root, project, catalog, args, {
    checking: command === 'check',
    config: values.config ? readJson(resolve(values.config)) : undefined,
    dryRun,
    log: console.log,
  })
}

try {
  main()
} catch (error) {
  console.error('Open Mechanics:', (error as Error).message)
  process.exitCode = 1
}
