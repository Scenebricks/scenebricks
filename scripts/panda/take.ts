/** Use separate local destinations so taking a new trick preserves the other clips. */
export const spill = process.argv.includes('--fall')
export const grinding = process.argv.includes('--grind')
if (spill && grinding) throw Error('Select one animation per export')
const directory = grinding ? 'rail-grind' : spill ? 'active-ragdoll' : 'rig'
export const folder = new URL('../../.dream-loop/' + directory + '/', import.meta.url)
export const clipName = 'Open-Mechanics-Panda-' + (grinding ? 'Grind' : spill ? 'Fall' : 'Rig')
