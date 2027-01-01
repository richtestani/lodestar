// ============================================================
// toolbox/config-edit.mjs — lets a tool change src/config/ without
// rewriting it. Tools get it as `ctx.config`.
//
//   await ctx.config.items(['podcast', 'episodes'])        the list, with each item's git state
//   await ctx.config.addItem(['podcast', 'episodes'], ep)  new item at the top
//   await ctx.config.undoItem(['podcast', 'episodes'], src)
//   await ctx.config.setInItem(['tourDates', 'shows'], src, 'status', 'sold-out')
//   await ctx.config.set(['podcast', 'publish', 'limit'], 50)
//
// A path starts at a module's name in `moduleDefaults` (src/config/index.js),
// or at a page: ctx.config.onPage('shop', 'items') is the path to the items of
// the page with that slug.
// The value is followed to the file it's really written in, through imports,
// constants and `...spread`, and only that piece of text changes: comments,
// order and formatting elsewhere stay as they were.
//
// Before a file is saved, the new version is loaded and compared with the
// old one. If anything other than the intended value differs, or it
// doesn't load, nothing is written.
//
// Undo is only for items these functions added, and only until they're in a
// git commit. That rule is checked here, not in the tool's page.
// ============================================================
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { isDeepStrictEqual } from 'node:util'
import { pathToFileURL } from 'node:url'
import { parseAst } from 'vite'
import { lastPublishes } from '../publish/config.mjs'

const INDEX = 'src/config/index.js'
const LEDGER = 'node_modules/.cache/lodestar-tools/added.json' // items added from the toolbox
const fail = (status, msg) => Object.assign(new Error(msg), { status })
const plain = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)))

// ---- finding a value in the source ---------------------------

function parse(file) {
  const code = fs.readFileSync(file, 'utf8')
  try { return { file, code, body: parseAst(code).body } } catch (err) { throw fail(422, `${path.basename(file)} has a syntax error: ${err.message}`) }
}

// what `export default …` / `export const name = …` holds
function exported(mod, name) {
  for (const n of mod.body) {
    if (name === 'default' && n.type === 'ExportDefaultDeclaration') return n.declaration
    if (n.type !== 'ExportNamedDeclaration') continue
    for (const d of n.declaration?.declarations || []) if (d.id.name === name) return d.init
    for (const s of n.specifiers || []) {
      if ((s.exported.name ?? s.exported.value) !== name) continue
      return n.source ? { type: 'From', source: n.source.value, name: s.local.name ?? s.local.value } : s.local
    }
  }
  return null
}

// Follows a name to its value. -> { mod, node, crossed: export name when it's in another file }
function follow(mod, node) {
  let crossed = null
  for (let hops = 0; hops < 20 && node; hops++) {
    let from = node.type === 'From' ? node : null
    if (node.type === 'Identifier') {
      const { name } = node
      node = null
      for (const n of mod.body) {
        const decl = n.type === 'ExportNamedDeclaration' ? n.declaration : n
        if (decl?.type === 'VariableDeclaration') for (const d of decl.declarations) if (d.id.name === name) node = d.init
        if (n.type === 'ImportDeclaration') {
          for (const s of n.specifiers) {
            if (s.local.name !== name || s.type === 'ImportNamespaceSpecifier') continue
            from = { source: n.source.value, name: s.type === 'ImportDefaultSpecifier' ? 'default' : s.imported.name ?? s.imported.value }
          }
        }
      }
    }
    if (from) {
      if (!from.source.startsWith('.')) return null
      const file = path.resolve(path.dirname(mod.file), from.source)
      if (!fs.existsSync(file) || !/\.m?js$/.test(file)) return null
      mod = parse(file)
      crossed = from.name
      node = exported(mod, from.name)
    } else if (node?.type !== 'Identifier') return node ? { mod, node, crossed } : null
  }
  return null
}

const keyOf = (p) => (p.computed ? null : String(p.key.name ?? p.key.value))

// Walks `keys` down from a value. `root` is the export the keys count from,
// so the result can be checked by loading that file on its own.
// -> { found, node, prop, parent, mod, root: { name, keys } }, or with found:
// false the deepest object reached and the keys still missing under it.
function walk(mod, node, keys, root) {
  const at = follow(mod, node)
  if (!at) return null
  if (at.crossed) root = { name: at.crossed, keys }
  mod = at.mod
  node = at.node
  if (!keys.length) return { found: true, mod, node, root }
  const [key, ...rest] = keys

  if (node.type === 'MemberExpression' && !node.computed) return walk(mod, node.object, [node.property.name, ...keys], root)
  if (node.type === 'ArrayExpression' && Number.isInteger(key)) {
    return node.elements[key] && !node.elements.some((e) => !e || e.type === 'SpreadElement') ? walk(mod, node.elements[key], rest, root) : null
  }
  if (node.type !== 'ObjectExpression') return null

  let miss = { found: false, mod, node, missing: keys, root }
  for (const p of [...node.properties].reverse()) { // the last one wins, as in JS
    if (p.type === 'Property' && keyOf(p) === String(key)) {
      const r = walk(mod, p.value, rest, root)
      return r?.found && !rest.length && r.mod === mod ? { ...r, prop: p, parent: node } : r
    }
    if (p.type !== 'SpreadElement') continue
    const r = walk(mod, p.argument, keys, root)
    if (r?.found) return r
    if (r && r.missing.length < miss.missing.length) miss = r
  }
  return miss
}

// ---- writing values as source --------------------------------

const quote = (s) => `'${JSON.stringify(s).slice(1, -1).replace(/\\"/g, '"').replace(/'/g, "\\'")}'`
function toSource(v, json, pad) {
  if (json) return JSON.stringify(v, null, 2).replace(/\n/g, `\n${pad}`)
  if (typeof v === 'string') return quote(v)
  if (v === null || typeof v !== 'object') return JSON.stringify(v)
  const inner = pad + '  '
  const parts = Array.isArray(v) ? v.map((x) => toSource(x, json, inner))
    : Object.entries(v).filter(([, x]) => x !== undefined).map(([k, x]) => `${/^[a-z_$][\w$]*$/i.test(k) ? k : quote(k)}: ${toSource(x, json, inner)}`)
  const [a, z] = Array.isArray(v) ? '[]' : '{}'
  if (!parts.length) return a + z
  if (Array.isArray(v) && v.every((x) => typeof x !== 'object')) return `[${parts.join(', ')}]`
  return `${a}\n${parts.map((p) => `${inner}${p},\n`).join('')}${pad}${z}`
}
const indentAt = (code, pos) => code.slice(code.lastIndexOf('\n', pos - 1) + 1).match(/^[ \t]*/)[0]
const jsonStyle = (obj) => obj?.type === 'ObjectExpression' && obj.properties.some((p) => p.type === 'Property' && p.key.type === 'Literal')
const splice = (s, a, b, text) => s.slice(0, a) + text + s.slice(b)

function getIn(o, keys) { return keys.reduce((x, k) => x?.[k], o) }
function setIn(o, keys, v) {
  if (!keys.length) return v
  const at = keys.slice(0, -1).reduce((x, k) => (x[k] ??= {}), o)
  at[keys.at(-1)] = v
  return o
}

// ---- git ------------------------------------------------------

// A file as it was in a commit: '' when it wasn't there, null without git.
function fileAt(root, file, rev = 'HEAD') {
  const git = (...args) => spawnSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28 })
  if (git('rev-parse', '--verify', '--quiet', `${rev}^{commit}`).status !== 0) return null
  const r = git('show', `${rev}:./${path.relative(root, file).split(path.sep).join('/')}`)
  return r.status === 0 ? r.stdout : ''
}

// ============================================================
export function configEditor(ctx) {
  const rel = (file) => path.relative(ctx.root, file).split(path.sep).join('/')
  const index = () => parse(path.join(ctx.root, INDEX))

  // the page with this slug in site.pages, then `rest` inside it
  function locateOnPage(slug, rest) {
    const mod = index()
    const site = exported(mod, 'site')
    const pages = site && walk(mod, site, ['pages'], { name: 'site', keys: ['pages'] })
    if (!pages?.found || pages.node.type !== 'ArrayExpression') return null
    for (const [i, el] of pages.node.elements.entries()) {
      if (!el || el.type === 'SpreadElement') return null // positions after it aren't known
      const root = (keys) => ({ name: pages.root.name, keys: [...pages.root.keys, i, ...keys] })
      const at = walk(pages.mod, el, ['slug'], root(['slug']))
      if (at?.found && at.node.type === 'Literal' && at.node.value === slug) return walk(pages.mod, el, rest, root(rest))
    }
    return null
  }

  const label = ([first, ...rest]) => (first?.page != null ? [`the /${first.page} page's`, rest.join('.')].join(' ') : [first, ...rest].join('.'))

  function locate(keys) {
    if (keys[0]?.page != null) return locateOnPage(keys[0].page, keys.slice(1))
    const mod = index()
    const node = exported(mod, 'moduleDefaults')
    return node && walk(mod, node, keys, { name: 'moduleDefaults', keys })
  }

  function list(keys) {
    const at = locate(keys)
    if (!at?.found) throw fail(404, keys[0]?.page != null ? `Couldn't find ${label(keys)} list in src/config/.` : `No ${label(keys)} list in src/config/modules/${keys[0]}.js.`)
    if (at.node.type !== 'ArrayExpression' || at.node.elements.some((e) => !e || e.type === 'SpreadElement')) {
      throw fail(422, `${label(keys)} in ${rel(at.mod.file)} is put together by code, so it has to be edited by hand.`)
    }
    return at
  }

  // Loads a version of a file from a copy next to it, so its imports work.
  let copies = 0
  async function load(file, code, name) {
    const copy = path.join(path.dirname(file), `.lodestar-check-${process.pid}-${++copies}.mjs`)
    try {
      fs.writeFileSync(copy, code)
      return plain((await import(pathToFileURL(copy).href))[name])
    } finally { fs.rmSync(copy, { force: true }) }
  }

  async function save(at, code, change) {
    const { file } = at.mod
    const want = change(await load(file, at.mod.code, at.root.name))
    let got
    try { got = await load(file, code, at.root.name) } catch (err) { throw fail(500, `Not saved: ${rel(file)} wouldn't load afterwards (${err.message}).`) }
    if (!isDeepStrictEqual(got, plain(want))) throw fail(500, `Not saved: the change to ${rel(file)} would have altered something else. Edit it by hand.`)
    if (fs.readFileSync(file, 'utf8') !== at.mod.code) throw fail(409, `${rel(file)} was changed by something else just now. Try again.`)
    fs.writeFileSync(file, code)
    ctx.log(`config: saved ${rel(file)}`)
    await forget(file)
  }

  // the dev server would otherwise hand out the old config until its file
  // watcher catches up
  async function forget(file) {
    const f = file.split(path.sep).join('/')
    for (const env of Object.values(ctx.server?.environments || {})) env.moduleGraph?.onFileChange(f)
  }

  // ---- items added from the toolbox
  const ledgerFile = () => path.join(ctx.root, LEDGER)
  const ledger = () => { try { return JSON.parse(fs.readFileSync(ledgerFile(), 'utf8')) } catch { return [] } }
  function saveLedger(rows) {
    fs.mkdirSync(path.dirname(ledgerFile()), { recursive: true })
    fs.writeFileSync(ledgerFile(), JSON.stringify(rows, null, 2) + '\n')
  }

  function stateOf(at) {
    const { file, code } = at.mod
    const head = fileAt(ctx.root, file)
    const done = lastPublishes(ctx.root)
    const last = done.production || null
    const live = last?.commit ? fileAt(ctx.root, file, last.commit) : null
    const added = ledger().filter((r) => r.file === rel(file))
    return (node) => {
      const src = code.slice(node.start, node.end)
      const committed = head == null ? null : head.includes(src)
      return {
        src, committed,
        published: live == null ? null : live.includes(src) ? last.at : false,
        canUndo: committed === false && added.some((r) => r.src === src),
      }
    }
  }

  function find(at, src) {
    const hits = at.node.elements.filter((e) => at.mod.code.slice(e.start, e.end) === src)
    if (hits.length !== 1) throw fail(409, 'That entry has changed since this page loaded. Reload and try again.')
    return hits[0]
  }

  // one change at a time
  let queue = Promise.resolve()
  const oneAtATime = (fn) => (...args) => {
    const run = queue.then(() => fn(...args))
    queue = run.catch(() => {})
    return run
  }

  return {
    // the path to something on a page, for the functions below
    onPage: (slug, ...keys) => [{ page: slug }, ...keys],

    // the module's settings as the site sees them
    async get(name) {
      const { moduleDefaults = {} } = await ctx.server.ssrLoadModule('/src/site.config.js')
      return moduleDefaults[name]
    },

    // Is a module used: has sitewide defaults, or sits in a section somewhere?
    async uses(name) {
      const { site, moduleDefaults = {} } = await ctx.server.ssrLoadModule('/src/site.config.js')
      if (moduleDefaults[name]) return true
      const seen = new Set()
      const look = (v) => {
        if (!v || typeof v !== 'object' || seen.has(v)) return false
        seen.add(v)
        return v.module === name || Object.values(v).some(look)
      }
      return look(site)
    },

    // -> { file, items: [{ value, src, committed, published, canUndo }] }
    //   committed  null without git
    //   published  when it went live (ISO date), false if it hasn't, null if unknown
    async items(keys) {
      const at = list(keys)
      const state = stateOf(at)
      const values = getIn(await load(at.mod.file, at.mod.code, at.root.name), at.root.keys) || []
      return { file: rel(at.mod.file), items: at.node.elements.map((e, i) => ({ value: values[i], ...state(e) })) }
    },

    addItem: oneAtATime(async (keys, value) => {
      const at = list(keys)
      const { code, file } = at.mod
      const { elements, start } = at.node
      const outer = indentAt(code, start)
      const first = elements[0]
      const ownLine = first && /\n\s*$/.test(code.slice(0, first.start))
      const pad = ownLine ? indentAt(code, first.start) : outer + '  '
      const json = first ? jsonStyle(first) : !!at.prop && at.prop.key.type === 'Literal'
      const src = toSource(value, json, pad)
      // JSON style has no trailing comma; the rest of the list keeps its own
      const tail = first ? ',' : (json ? '' : ',') + `\n${outer}`
      await save(at, splice(code, start + 1, start + 1, `\n${pad}${src}${tail}`), (v) => {
        getIn(v, at.root.keys).unshift(value)
        return v
      })
      saveLedger([...ledger().slice(-200), { file: rel(file), src, at: new Date().toISOString() }])
      return { file: rel(file), src }
    }),

    undoItem: oneAtATime(async (keys, src) => {
      const at = list(keys)
      const el = find(at, src)
      const state = stateOf(at)(el)
      if (!state.canUndo) {
        throw fail(403, state.committed ? "This one is already committed, so it can't be undone here."
          : state.committed === null ? "Undo needs git, to know whether it's been committed." : "Only something added from this page can be undone.")
      }
      const { code, file } = at.mod
      const i = at.node.elements.indexOf(el)
      let a = el.start, b = el.end
      while (/\s/.test(code[a - 1])) a--
      const comma = code.slice(b).match(/^\s*,/)
      if (comma) b += comma[0].length
      let next = splice(code, a, b, '')
      if (at.node.elements.length === 1) next = next.slice(0, a) + next.slice(a).replace(/^\s*\]/, ']')
      await save(at, next, (v) => {
        getIn(v, at.root.keys).splice(i, 1)
        return v
      })
      saveLedger(ledger().filter((r) => !(r.file === rel(file) && r.src === src)))
      return { file: rel(file) }
    }),

    // Changes one field of one item. What may change is up to the tool.
    setInItem: oneAtATime(async (keys, src, key, value) => {
      const before = list(keys)
      const i = before.node.elements.indexOf(find(before, src))
      await put([...keys, i, key], value)
      const after = list(keys)
      const el = after.node.elements[i]
      const now = after.mod.code.slice(el.start, el.end)
      const file = rel(after.mod.file)
      saveLedger(ledger().map((r) => (r.file === file && r.src === src ? { ...r, src: now } : r)))
      return { file, src: now }
    }),

    set: oneAtATime((keys, value) => put(keys, value)),
  }

  async function put(keys, value) {
    const at = locate(keys)
    if (!at) throw fail(422, `${label(keys)} is put together by code, so it has to be edited by hand.`)
    const { code } = at.mod
    let next
    if (at.found) {
      if (isDeepStrictEqual(getIn(await load(at.mod.file, code, at.root.name), at.root.keys), plain(value))) return { file: rel(at.mod.file) }
      next = splice(code, at.node.start, at.node.end, toSource(value, jsonStyle(at.parent), indentAt(code, at.node.start)))
    } else {
      // add the missing key (and any objects it needs) to the end of the
      // deepest object there is
      const [key, ...rest] = at.missing
      const json = jsonStyle(at.node)
      const wrapped = rest.reduceRight((v, k) => ({ [k]: v }), value)
      const lastProp = at.node.properties.at(-1)
      const oneLine = lastProp && !code.slice(at.node.start, lastProp.start).includes('\n')
      const outer = indentAt(code, at.node.start)
      const pad = lastProp && !oneLine ? indentAt(code, lastProp.start) : outer + '  '
      const name = json || !/^[a-z_$][\w$]*$/i.test(key) ? JSON.stringify(key) : key
      const entry = `${name}: ${toSource(wrapped, json, pad)}`
      next = lastProp ? splice(code, lastProp.end, lastProp.end, oneLine ? `, ${entry}` : `,\n${pad}${entry}`)
        : splice(code, at.node.start, at.node.end, `{\n${pad}${entry}${json ? '' : ','}\n${outer}}`)
    }
    await save(at, next, (v) => setIn(v, at.root.keys, value))
    return { file: rel(at.mod.file) }
  }
}
