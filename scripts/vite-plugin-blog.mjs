// ============================================================
// vite-plugin-blog.mjs — provides `virtual:lodestar-blog`, the list
// of posts for every blog folder in src/content/ (any folder except
// docs/). A blog page in config/pages/ reads the folder it points at.
//
//   import { posts } from 'virtual:lodestar-blog'
//   posts.blog  → [{ slug, title, date, description, image, minutes,
//                    hidden, load }]   newest first
//
// Hidden posts (`draft: true`, or a `date:` still in the future):
//   • dev:   listed, flagged with `hidden: 'draft' | 'scheduled'`, so you
//            can preview them
//   • build: left out completely. No entry and no import, so the post's
//            text isn't anywhere in the built site. A scheduled post goes
//            live with the first build after its date.
// ============================================================
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const VIRTUAL_ID = 'virtual:lodestar-blog'
const RESOLVED_ID = '\0' + VIRTUAL_ID
const NOT_BLOGS = new Set(['docs'])

export default function lodestarBlog() {
  let root, contentDir, isBuild, core, last = ''

  const loadCore = async () => {
    core = await import(pathToFileURL(path.join(root, 'src/blog/core.js')).href + `?t=${Date.now()}`)
  }

  function folders() {
    if (!fs.existsSync(contentDir)) return []
    return fs.readdirSync(contentDir, { withFileTypes: true })
      .filter(d => d.isDirectory() && !NOT_BLOGS.has(d.name) && !d.name.startsWith('.'))
      .map(d => d.name)
  }

  function generate() {
    const now = new Date()
    const out = []
    for (const folder of folders()) {
      const dir = path.join(contentDir, folder)
      const posts = []
      for (const file of fs.readdirSync(dir).filter(f => f.endsWith('.md'))) {
        const post = core.postFromFile(file, fs.readFileSync(path.join(dir, file), 'utf8'))
        const hidden = core.hiddenReason(post, now)
        if (hidden && isBuild) continue
        posts.push({ ...post, hidden, file: `/src/content/${folder}/${file}` })
      }
      core.sortPosts(posts)
      const entries = posts.map(({ file, ...p }) =>
        `    { ...${JSON.stringify(p)}, load: () => import(${JSON.stringify(file)}) }`)
      out.push(`  ${JSON.stringify(folder)}: [\n${entries.join(',\n')}\n  ]`)
    }
    return `export const posts = {\n${out.join(',\n')}\n}\n`
  }

  return {
    name: 'lodestar-blog',

    // When this build was made, for modules that hide scheduled things: the
    // page then agrees with files written by the same build (a podcast feed).
    // Undefined in dev, where "now" is the right answer.
    config: (_config, { command }) => (command === 'build'
      ? { define: { 'import.meta.env.LODESTAR_BUILT_AT': JSON.stringify(new Date().toISOString()) } } : undefined),

    async configResolved(config) {
      root = config.root
      contentDir = path.join(root, 'src/content')
      isBuild = config.command === 'build'
      await loadCore()
    },

    resolveId(id) {
      return id === VIRTUAL_ID ? RESOLVED_ID : null
    },

    load(id) {
      if (id !== RESOLVED_ID) return null
      return (last = generate())
    },

    configureServer(server) {
      // A post added, removed, renamed, or its frontmatter edited changes
      // the list. Body edits hot-reload through the .md module as usual.
      const onChange = (file) => {
        const rel = path.relative(contentDir, path.resolve(file))
        if (rel.startsWith('..') || !rel.endsWith('.md') || NOT_BLOGS.has(rel.split(path.sep)[0])) return
        if (generate() === last) return
        const graph = server.environments?.client?.moduleGraph || server.moduleGraph
        const mod = graph.getModuleById(RESOLVED_ID)
        if (mod) graph.invalidateModule(mod)
        ;(server.environments?.client?.hot || server.ws).send({ type: 'full-reload' })
      }
      for (const ev of ['add', 'unlink', 'change']) server.watcher.on(ev, onChange)
      // new blog folders too, not just ones that existed at startup
      server.watcher.add(contentDir)
    },
  }
}
