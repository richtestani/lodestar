#!/usr/bin/env node
// ============================================================
// scripts/publish-setup.mjs — `npm run publish:setup`
//
// Walks through connecting this site to its server, then writes
// publish.config.js:
//   1. where: live URL, server (ssh alias or user@host), folder
//   2. your SSH key: finds it, or shows how to make one and add it to Forge
//   3. a test connection with no password prompt (what Publish needs),
//      with a plain-English fix for whatever goes wrong
//   4. writes the config; then try `npm run publish -- --dry-run`
//
// It never edits ~/.ssh/config or anything on the server; it prints the
// commands to copy instead. deploy/PUBLISHING.md has the same steps by hand.
// ============================================================
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import readline from 'node:readline'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { loadConfig, configSource, siteAddress, CONFIG_FILE, DEFAULT_EXCLUDE } from './publish/config.mjs'

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const C = process.stdout.isTTY ? { dim: '\x1b[2m', b: '\x1b[1m', g: '\x1b[32m', y: '\x1b[33m', red: '\x1b[31m', c: '\x1b[36m', r: '\x1b[0m' } : { dim: '', b: '', g: '', y: '', red: '', c: '', r: '' }
const log = (s = '') => process.stdout.write(s + '\n')
const ok = (s) => log(`  ${C.g}✓${C.r} ${s}`)
const bad = (s) => log(`  ${C.red}✕${C.r} ${s}`)
const note = (s) => log(`  ${C.y}!${C.r} ${s}`)
const cmd = (s) => log(`      ${C.c}${s}${C.r}`)
const head = (n, s) => log(`\n${C.b}${n}. ${s}${C.r}`)

// Answers are queued line by line, so pasted or piped answers aren't lost
const rl = readline.createInterface({ input: process.stdin, terminal: false })
const lines = [], waiting = []
let closed = false
rl.on('line', (l) => (waiting.length ? waiting.shift()(l) : lines.push(l)))
rl.on('close', () => { closed = true; while (waiting.length) waiting.shift()('') })
function nextLine(prompt) {
  process.stdout.write(prompt)
  if (lines.length) { const l = lines.shift(); if (!process.stdin.isTTY) process.stdout.write(l + '\n'); return Promise.resolve(l) }
  if (closed) { process.stdout.write('\n'); return Promise.resolve('') }
  return new Promise((resolve) => waiting.push((l) => { if (!process.stdin.isTTY) process.stdout.write(l + '\n'); resolve(l) }))
}
async function ask(q, def = '') {
  const a = (await nextLine(`  ${q}${def ? ` ${C.dim}[${def}]${C.r}` : ''}: `)).trim()
  return a || def
}
async function yes(q, def = true) {
  const a = (await nextLine(`  ${q} ${C.dim}(${def ? 'Y/n' : 'y/N'})${C.r} `)).trim()
  return a ? /^y(es)?$/i.test(a) : def
}
const has = (bin) => spawnSync(process.platform === 'win32' ? 'where' : 'which', [bin], { stdio: 'ignore' }).status === 0

// Host entries from ~/.ssh/config (not wildcards)
function sshAliases() {
  const f = path.join(os.homedir(), '.ssh/config')
  if (!fs.existsSync(f)) return []
  return [...fs.readFileSync(f, 'utf8').matchAll(/^\s*Host\s+(.+)$/gim)]
    .flatMap((m) => m[1].split(/\s+/)).filter((h) => h && !/[*?!]/.test(h))
}
function publicKeys() {
  const dir = path.join(os.homedir(), '.ssh')
  return ['id_ed25519.pub', 'id_ecdsa.pub', 'id_rsa.pub'].map((f) => path.join(dir, f)).filter((f) => fs.existsSync(f))
}
const tilde = (f) => f.replace(os.homedir(), '~')

// ---- intro
log(`\n${C.b}✶ Lodestar publish setup${C.r}`)
log(`${C.dim}Connects this site to its server so \`npm run publish\` and the toolbox's Publish button can upload it.`)
log(`Nothing here edits your SSH settings or the server; you'll get commands to copy instead.${C.r}`)

if (!has('ssh')) { bad('ssh isn\'t installed. On a Mac it comes with the system; on Windows use WSL or install OpenSSH.'); process.exit(1) }
if (!has('rsync')) { bad('rsync isn\'t installed. Mac: it comes with the system. Linux: sudo apt install rsync.'); process.exit(1) }

const existing = await loadConfig(ROOT)
if (existing.errors.length) note(`The current ${CONFIG_FILE} has problems; we'll write a fresh one:\n      ${existing.errors.join('\n      ')}`)
const aliases = sshAliases()
const address = siteAddress(ROOT) // given when the site was made

async function askTarget(name, prev = {}) {
  log(`\n${C.b}${name}${C.r}`)
  let url = (await ask('Live address of the site', prev.url || (name === 'production' ? address || 'https://' : ''))).replace(/\/+$/, '')
  let domain = ''
  try { domain = new URL(url).hostname } catch {}
  if (!domain) url = '' // left blank or not a URL: no live check after publishing
  if (aliases.length) log(`  ${C.dim}Aliases in ~/.ssh/config: ${aliases.join(', ')}${C.r}`)
  let host = ''
  while (!/^(?:[\w.-]+@)?[\w.-]+$/.test(host)) host = await ask('Server: an alias from ~/.ssh/config, or user@host (Forge: forge@your-server-ip)', prev.host || aliases[0] || '')
  let dir = ''
  while (!/^\/[\w.\/~+-]+$/.test(dir) || dir.split('/').filter(Boolean).length < 3) {
    dir = await ask('Folder the site is served from (Forge: /home/forge/<site>/public)', prev.path || (domain ? `/home/forge/${domain.replace(/^www\./, '')}/public/` : ''))
    if (dir.split('/').filter(Boolean).length < 3) note('That\'s too high up: every publish makes this folder an exact copy of the build. Use the site\'s own public folder.')
  }
  if (!dir.endsWith('/')) dir += '/'
  const extra = (prev.exclude || []).filter((e) => !DEFAULT_EXCLUDE.includes(e))
  return { name, url, host, path: dir, port: prev.port || null, exclude: extra }
}

// ---- 1. where
head(1, 'Where the site goes')
const prev = existing.targets
const targets = { production: await askTarget('production', prev.production) }
if (prev.staging || await yes('Add a staging target too?', false)) targets.staging = await askTarget('staging', prev.staging)

// a user@host means there's no alias yet: suggest one
for (const t of Object.values(targets)) {
  if (!t.host.includes('@') && aliases.includes(t.host)) continue
  if (!t.host.includes('@')) { note(`"${t.host}" isn't in ~/.ssh/config. That works if it's a real host name; an alias is easier to reuse.`); continue }
  const [user, server] = t.host.split('@')
  const alias = (t.url ? new URL(t.url).hostname.replace(/^www\./, '').split('.')[0] : 'site') + '-server'
  log(`\n  ${C.dim}Optional: give this server a short name. Add this to ~/.ssh/config (open it with: open -e ~/.ssh/config):${C.r}`)
  log(`${C.c}      Host ${alias}\n        HostName ${server}\n        User ${user}\n        IdentityFile ~/.ssh/id_ed25519\n        AddKeysToAgent yes\n        UseKeychain yes${C.r}  ${C.dim}# UseKeychain is Mac-only; remove it elsewhere${C.r}`)
  if (await yes(`Added it? Use "${alias}" instead of ${t.host}`, false)) t.host = alias
}

// ---- 2. key
head(2, 'Your SSH key')
const keys = publicKeys()
if (!keys.length) {
  bad('No SSH key found in ~/.ssh. Make one (press Enter to accept the defaults; a passphrase is a good idea):')
  cmd('ssh-keygen -t ed25519 -C "you@example.com"')
} else {
  ok(`Found ${keys.map(tilde).join(', ')}`)
}
const key = keys[0] || path.join(os.homedir(), '.ssh/id_ed25519.pub')
log(`  ${C.dim}The server needs your public key. In Forge: your server → SSH Keys → add key, user "forge".${C.r}`)
log(`  ${C.dim}Copy it to the clipboard with:${C.r}`)
cmd(process.platform === 'darwin' ? `pbcopy < ${tilde(key)}` : `cat ${tilde(key)}`)
log(`  ${C.dim}(Not Forge? This adds it for any server you can log into with a password:)${C.r}`)
cmd(`ssh-copy-id -i ${tilde(key)} ${Object.values(targets)[0].host}`)

// ---- 3. test
head(3, 'Testing the connection')
log(`  ${C.dim}Publish connects without a password prompt, so this test does too.${C.r}`)
let allGood = true
const tested = async () => {
  allGood = true
  for (const t of Object.values(targets)) {
    const r = spawnSync('ssh', [...(t.port ? ['-p', String(t.port)] : []), '-o', 'BatchMode=yes', '-o', 'ConnectTimeout=10', t.host,
      `test -d '${t.path}' && echo LODESTAR_OK || echo LODESTAR_MISSING`], { encoding: 'utf8', timeout: 20000 })
    const err = (r.stderr || '') + (r.error?.message || '')
    if (r.stdout.includes('LODESTAR_OK')) { ok(`${t.name}: connected to ${t.host}, and ${t.path} exists`); continue }
    allGood = false
    if (r.stdout.includes('LODESTAR_MISSING')) {
      bad(`${t.name}: connected, but ${t.path} doesn't exist on the server.`)
      log(`      ${C.dim}Check the path in Forge (the site's folder), or create it:${C.r}`); cmd(`ssh ${t.host} mkdir -p ${t.path}`)
    } else if (/Host key verification failed/i.test(err)) {
      bad(`${t.name}: this computer hasn't met the server yet. Connect once by hand and answer "yes":`); cmd(`ssh ${t.host}`)
    } else if (/Permission denied/i.test(err)) {
      bad(`${t.name}: the server refused the key.`)
      log(`      ${C.dim}Either the public key isn't on the server yet (step 2), or it has a passphrase that isn't loaded. Load it with:${C.r}`)
      cmd(process.platform === 'darwin' ? `ssh-add --apple-use-keychain ${tilde(key.replace(/\.pub$/, ''))}` : `ssh-add ${tilde(key.replace(/\.pub$/, ''))}`)
    } else if (/Could not resolve hostname/i.test(err)) {
      bad(`${t.name}: "${t.host}" isn't a known host or alias. Check ~/.ssh/config or use user@ip.`)
    } else if (/timed out|Connection refused|No route/i.test(err) || r.error?.code === 'ETIMEDOUT') {
      bad(`${t.name}: couldn't reach ${t.host}. Is the IP right, and does the firewall allow SSH from here?`)
    } else {
      bad(`${t.name}: ssh failed: ${err.trim().split('\n').pop() || `exit ${r.status}`}`)
    }
  }
}
await tested()
while (!allGood && await yes('Fixed it? Test again', true)) await tested()

// ---- 4. write
head(4, `Saving ${CONFIG_FILE}`)
// Same address as .env.production: leave it out, so it's only kept in one place
if (targets.production.url && targets.production.url === address) {
  targets.production.url = ''
  log(`  ${C.dim}The live address (${address}) comes from .env.production, so it isn't repeated here.${C.r}`)
}
const src = configSource(targets)
log(src.split('\n').filter((l) => !l.startsWith('//')).map((l) => `  ${C.dim}${l}${C.r}`).join('\n'))
if (await yes(existing.exists ? `Overwrite ${CONFIG_FILE}?` : `Write ${CONFIG_FILE}?`, true)) {
  fs.writeFileSync(path.join(ROOT, CONFIG_FILE), src)
  ok(`Wrote ${CONFIG_FILE}. It has no secrets, so commit it.`)
} else note('Not written.')
rl.close()

log(`\n${C.b}Next${C.r}`)
log(`  ${C.dim}See what would be uploaded, without changing the server:${C.r}`); cmd('npm run publish -- --dry-run')
log(`  ${C.dim}Then publish for real, from the terminal or the toolbox (/__tools → Publish):${C.r}`); cmd('npm run publish')
if (!allGood) note('The connection test didn\'t pass yet, so publishing will fail until it does. Run this again any time.')
log()
