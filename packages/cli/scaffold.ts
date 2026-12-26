import { lstatSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { requiredFiles } from '../module-schema/catalog'
import { validateManifest, validateSlug } from '../module-schema/validate'
import { Plan, checkedPath, json } from './files'

export function scaffold(
  root: string,
  project: string,
  id: string,
  category = 'utility',
  author = 'SceneBricks Contributors',
) {
  validateSlug(id)
  validateSlug(category)
  if (
    author !== 'SceneBricks Contributors' &&
    author !== 'Open Mechanics Contributors' &&
    !/^@?[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,37}[a-zA-Z0-9])?$/.test(author)
  ) {
    throw new Error('Use a GitHub login for --author')
  }
  const path = `modules/${category}/${id}`
  if (lstatSync(checkedPath(project, path), { throwIfNoEntry: false }))
    throw new Error(path + ' already exists')
  const plan = new Plan(project)
  for (const file of requiredFiles) {
    const template = readFileSync(join(root, 'templates/module', file), 'utf8')
    if (file === 'manifest.json') {
      const name = id
        .split('-')
        .map((part) => part[0].toUpperCase() + part.slice(1))
        .join(' ')
      const manifest = validateManifest({ ...JSON.parse(template), id, category, author, name })
      plan.file(path + '/' + file, json(manifest))
    } else {
      plan.file(path + '/' + file, template.replaceAll('sample-spin', id))
    }
  }
  return plan
}
