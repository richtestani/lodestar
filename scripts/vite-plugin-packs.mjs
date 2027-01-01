// ============================================================
// vite-plugin-packs.mjs — lets an installed package add its own build
// step. Each src/modules/pro*/vite.mjs is loaded if it exists:
//
//   export default ({ root }) => [somePlugin(root)]   // one Vite plugin or a list
//
// Without one, or with nothing installed, this adds nothing. Restart
// `npm run dev` after installing or updating a package.
// ============================================================
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

export default async function lodestarPacks(root = ROOT) {
  const dir = path.join(root, 'src/modules')
  const files = fs.readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && /^pro(-|$)/.test(d.name))
    .map((d) => path.join(dir, d.name, 'vite.mjs'))
    .filter((f) => fs.existsSync(f))
  const packs = await Promise.all(files.map(async (f) => (await import(pathToFileURL(f).href)).default({ root })))
  return packs.flat()
}
