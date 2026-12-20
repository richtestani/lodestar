// ============================================================
// Publish tool — the toolbox's button for `npm run publish`.
//
// It runs scripts/publish.mjs itself (same checks, same build, same
// rsync), so the terminal and the button can't drift apart, and streams
// its output to the page. The page shows the git state and runs the
// launch check first, and asks before anything is uploaded.
//
// One publish at a time. If the page is closed mid-publish the job
// keeps going (stopping rsync halfway would leave the server with half
// a site); reopen the tool to see how it ended.
// ============================================================
import path from 'node:path'
import { spawn } from 'node:child_process'
import { loadConfig, gitState, lastPublishes, CONFIG_FILE } from '../../../publish/config.mjs'

let job = null // { target, dryRun, started, log, code, listeners }
const view = (j) => j && { target: j.target, dryRun: j.dryRun, started: j.started, log: j.log.slice(-300000), code: j.code }
const fail = (status, msg) => Object.assign(new Error(msg), { status })

async function state(ctx) {
  const cfg = await loadConfig(ctx.root)
  return {
    config: { exists: cfg.exists, file: CONFIG_FILE, errors: cfg.errors, targets: Object.values(cfg.targets) },
    git: gitState(ctx.root),
    last: lastPublishes(ctx.root),
    job: view(job),
  }
}

async function run(ctx, { target, dryRun = false, allowFailures = false } = {}) {
  if (job && job.code === null) throw fail(409, 'A publish is already running.')
  const cfg = await loadConfig(ctx.root)
  if (cfg.errors.length) throw fail(400, cfg.errors.join(' '))
  if (typeof target !== 'string' || !cfg.targets[target]) throw fail(400, `No "${target}" target in ${CONFIG_FILE}.`)

  const args = [path.join(ctx.root, 'scripts/publish.mjs'), target, '--yes']
  if (dryRun) args.push('--dry-run')
  if (allowFailures) args.push('--allow-failures')
  // The dev server sets NODE_ENV=development; a build that inherits it
  // would be a development build.
  const env = { ...process.env, LODESTAR_PUBLISH_UI: '1', NO_COLOR: '1', FORCE_COLOR: '0' }
  delete env.NODE_ENV
  delete env.VITE_USER_NODE_ENV

  const j = job = { target, dryRun: !!dryRun, started: Date.now(), log: '', code: null, listeners: new Set() }
  const out = (s) => { j.log += s; for (const l of j.listeners) l(s) }
  ctx.log(`publish: ${dryRun ? 'dry run' : 'publishing'} → ${target}`)
  const child = spawn(process.execPath, args, { cwd: ctx.root, env, stdio: ['ignore', 'pipe', 'pipe'] })
  child.stdout.on('data', (d) => out(d.toString()))
  child.stderr.on('data', (d) => out(d.toString()))
  const done = new Promise((resolve) => {
    child.on('error', (err) => { out(`\n✕ Couldn't start publish: ${err.message}\n`) })
    child.on('close', (code) => {
      j.code = code ?? 1
      out(`\n::exit::${j.code}\n`)
      ctx.log(`publish: ${target} ${j.dryRun ? 'dry run ' : ''}${j.code === 0 ? 'finished' : `stopped (exit ${j.code})`}`)
      resolve()
    })
  })
  return {
    stream: async (write) => {
      write(j.log)
      j.listeners.add(write)
      await done
      j.listeners.delete(write)
    },
  }
}

export default {
  id: 'publish',
  title: 'Publish',
  description: 'Build the site and upload it to the server (npm run publish)',
  icon: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13V3.5"/><path d="M6.5 7 10 3.5 13.5 7"/><path d="M3.5 12.5v2.5a1.5 1.5 0 0 0 1.5 1.5h10a1.5 1.5 0 0 0 1.5-1.5v-2.5"/></svg>',
  page: new URL('./index.html', import.meta.url),
  api: {
    'GET state': (ctx) => state(ctx),
    'POST run': (ctx, body) => run(ctx, body),
  },
}
