import { realpathSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { asEntry, discover, readJson } from '../module-schema/catalog'
import { resolveModules } from '../module-schema/validate'
import { install, lockName } from './install'
import { existing } from './files'
import { sourceRevision } from '../module-schema/config'
import { moduleHistory, resolveRevision, withSnapshot } from './history'
import { scaffold } from './scaffold'

const usage = `Open Mechanics · local CLI
  npm run om -- list [--json] [--revision commit-or-tag]
  npm run om -- search <term> [--json] [--revision commit-or-tag]
  npm run om -- history <id> [--json]
  npm run om -- info <id[@version]> [--revision commit-or-tag]
  npm run om -- init --project ../app [--dry-run] [--revision commit-or-tag]
  npm run om -- add <id[@version]> ... --project ../app [--with-model] [--dry-run] [--revision commit-or-tag]
  npm run om -- add --config ./playground.json --project ../app [--dry-run] [--revision commit-or-tag]
  npm run om -- check [--project ../app] [--revision commit-or-tag]
  npm run om -- create-module <id> [--category utility] [--author github-login] [--dry-run]`

function main() {
  const {
    values,
    positionals: [command, ...args],
  } = parseArgs({
    options: {
      project: { type: 'string' },
      revision: { type: 'string' },
      'dry-run': { type: 'boolean' },
      'with-model': { type: 'boolean' },
      config: { type: 'string' },
      json: { type: 'boolean' },
      help: { type: 'boolean', short: 'h' },
      author: { type: 'string' },
      category: { type: 'string' },
    },
    allowPositionals: true,
  })
  if (!command || command === 'help' || values.help) return console.log(usage)
  if (values['with-model'] && command !== 'add') throw new Error('Use --with-model with add')
  const root = resolve(import.meta.dirname, '../..')
  const dest = resolve(values.project ?? '.')
  const project = existsSync(dest) ? realpathSync(dest) : dest
  const dryRun = values['dry-run'] ?? false
  if (command === 'history') {
    if (args.length !== 1 || values.revision !== undefined) throw new Error(usage)
    const records = moduleHistory(root, args[0])
    if (values.json) return console.log(JSON.stringify(records, null, 2))
    if (!records.length)
      return console.log('No compatible local Git history for this ID. Check the name and clone depth.')
    for (const r of records)
      console.log(`${r.id}@${r.version} ${r.commit} ${r.date} ${r.tags.join(' ') || '(untagged)'}`)
    return
  }
  if (command === 'create-module') {
    if (args.length !== 1 || values.revision !== undefined)
      throw new Error('Provide one working-tree module ID.\n' + usage)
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
  const isConsumer = ['init', 'add', 'check'].includes(command) && project !== root
  const config = command === 'add' && values.config ? readJson(resolve(values.config)) : undefined
  const bytes = isConsumer ? existing(project, lockName) : undefined
  const pins = new Set(
    [
      values.revision === undefined ? undefined : resolveRevision(root, values.revision),
      sourceRevision(config),
      bytes && sourceRevision(JSON.parse(bytes.toString('utf8'))),
    ].filter((v): v is string => !!v),
  )
  if (pins.size > 1)
    throw new Error(
      'Source revision mismatch between --revision, preset or lock. Choose a separate project for a different revision.',
    )
  const pin = [...pins][0]
  const run = (source: string) => {
    if (command === 'check' && !values.project && project === root) {
      if (args.length) throw new Error(usage)
      const catalog = discover(source, !!pin)
      return console.log(`Validated ${catalog.length} manifests, file contracts and dependencies.`)
    }
    const catalog = discover(source, true)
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
      return console.log(JSON.stringify({ ...asEntry(source, m), revision: pin }, null, 2))
    }
    if (
      !['init', 'add', 'check'].includes(command) ||
      (command !== 'add' && (args.length || values.config)) ||
      (command === 'add' && Boolean(args.length) === Boolean(values.config))
    )
      throw new Error(usage)
    if (project === root) throw new Error('Choose a consumer project with --project ../app')
    install(source, project, catalog, args, {
      checking: command === 'check',
      withModel: values['with-model'],
      config,
      revision: pin,
      dryRun,
      log: console.log,
    })
  }
  if (pin) return withSnapshot(root, resolveRevision(root, pin), run)
  return run(root)
}

try {
  main()
} catch (error) {
  console.error('Open Mechanics:', (error as Error).message)
  process.exitCode = 1
}
