# Publishing a Lodestar site

`npm run publish` builds the site and copies `public/` to your server with
rsync over SSH. The toolbox's **Publish** button (`/__tools` while
`npm run dev` runs) does the same thing, with a confirm step and live output.

The quick way to set it up is the guided setup, which asks a few questions,
tests the connection and writes `publish.config.js`:

```sh
npm run publish:setup
```

Below are the same steps by hand, for when you'd rather copy and paste, or
when something needs fixing.

---

## 1. An SSH key on your computer

Check whether you have one:

```sh
ls ~/.ssh/*.pub
```

If that lists nothing, make one. Press Enter to accept the default file; a
passphrase is a good idea, since step 4 means you won't have to type it again.

```sh
ssh-keygen -t ed25519 -C "you@example.com"
```

## 2. The key on the server

Copy your public key:

```sh
pbcopy < ~/.ssh/id_ed25519.pub     # Mac
cat ~/.ssh/id_ed25519.pub          # anywhere else: copy what it prints
```

- **Laravel Forge:** your server → **SSH Keys** → add the key, user `forge`.
- **Any server you can log into with a password** (e.g. Bluehost, after
  enabling SSH access in its control panel):

  ```sh
  ssh-copy-id -i ~/.ssh/id_ed25519.pub user@your-server
  ```

## 3. A short name for the server (optional, recommended)

Open your SSH config (it's fine if it doesn't exist yet):

```sh
touch ~/.ssh/config && open -e ~/.ssh/config     # Mac; elsewhere: nano ~/.ssh/config
```

Add a block like this, with your server's IP and user:

```
Host djj-server
  HostName 203.0.113.10
  User forge
  IdentityFile ~/.ssh/id_ed25519
  AddKeysToAgent yes
  UseKeychain yes
```

`UseKeychain` is Mac-only; leave it out elsewhere. Add `Port 2222` if SSH
isn't on the usual port 22. Now `djj-server` works anywhere a host goes.

## 4. Connect once, and test it the way Publish does

The first connection asks you to confirm the server's fingerprint. Type `yes`:

```sh
ssh djj-server
```

Publish connects **without** a password prompt (the toolbox button can't type
one for you). This tests exactly that, and should print `ok`:

```sh
ssh -o BatchMode=yes djj-server 'test -d /home/forge/djjadvisory.com/public && echo ok'
```

| What you see | What it means | Fix |
|---|---|---|
| `ok` | Ready | |
| `Permission denied (publickey)` | The server doesn't have your key, or the key has a passphrase that isn't loaded | Step 2, or load the key: `ssh-add --apple-use-keychain ~/.ssh/id_ed25519` (Mac) / `ssh-add ~/.ssh/id_ed25519` |
| `Host key verification failed` | You haven't connected once yet | `ssh djj-server` and answer `yes` |
| `Could not resolve hostname` | The alias or host name is wrong | Check the `Host` line in `~/.ssh/config` |
| Nothing printed | Connected, but that folder doesn't exist | Check the site's folder in Forge |
| Hangs, then times out | Wrong IP, or a firewall blocks SSH | Check the IP; in Forge, check the server's firewall rules |

## 5. publish.config.js

At the root of the site (the setup writes this for you):

```js
export default {
  production: {
    host: 'djj-server',                            // alias from ~/.ssh/config, or user@host
    path: '/home/forge/djjadvisory.com/public/',   // the site's web root on the server
    url:  'https://djjadvisory.com',               // optional: without it, VITE_SITE_URL in .env.production
    // port: 2222,                                 // if SSH isn't on 22
    // exclude: ['uploads/'],                      // more server paths to leave alone
  },
  // staging: { host: '…', path: '…', url: '…' },  // only if you have one
}
```

It holds no passwords or keys (access comes from your SSH key), so commit it.

**Be careful with `path`.** Every publish makes that folder an exact copy of
`public/`: files on the server that aren't in the build are **deleted**.
Publish always leaves `.well-known/` (SSL certificates) and `.htaccess`
(Apache/Bluehost routing, which you copy there by hand) alone. List anything
else that lives there, such as uploaded files, under `exclude`. A path too
close to the top of the server (like `/home/forge`) is refused.

## 6. Publish

See what would change without changing anything:

```sh
npm run publish -- --dry-run
```

Then for real:

```sh
npm run publish                # production
npm run publish -- staging     # another target
```

What happens, stopping at the first problem:

1. **Git:** refuses if anything is uncommitted; asks if commits aren't pushed.
2. **Build:** `npm run build` (or `build:staging` for a staging target).
3. **Launch check** (production): if anything fails, asks before going on.
4. **Upload:** `rsync -avz --delete` from `public/` to the server.
5. **Live check:** requests the site's URL and prints the status.

Each publish, including ones that stop or fail, adds a line to
`publish.log` (not committed), which the toolbox's Overview and Publish
tools read. A publish also uploads a small `version.json` (commit, time,
LodeStar version) so the Overview can tell which commit the live site is
running.

Flags: `--yes` doesn't ask (for scripts), `--allow-failures` publishes even
if the launch check fails, and `--skip-build` uploads the existing `public/`.

---

## Adding all this to a site made from an older Lodestar

Sites copied from Lodestar before the toolbox existed don't have these files.
Copy them over from an up-to-date Lodestar folder. In the site's folder,
change `LODESTAR` to wherever your Lodestar folder is:

```sh
LODESTAR=~/Sites/lodestar

# the toolbox, launch check and publish
cp -R "$LODESTAR/scripts/toolbox" "$LODESTAR/scripts/launch-check" "$LODESTAR/scripts/publish" scripts/
cp "$LODESTAR/scripts/launch-check.mjs" "$LODESTAR/scripts/publish.mjs" "$LODESTAR/scripts/publish-setup.mjs" scripts/
cp "$LODESTAR/deploy/PUBLISHING.md" deploy/

# the old theme editor is now part of the toolbox
rm -f scripts/vite-plugin-theme-editor.mjs scripts/theme-editor.html
```

Then make three small edits:

1. **`vite.config.js`:** replace the theme editor import and plugin line
   (if the site has them) with the toolbox:

   ```js
   import lodestarToolbox from './scripts/toolbox/index.mjs'
   // …in plugins:
   lodestarToolbox(),
   ```

2. **`package.json`:** in `"scripts"`, add the launch check to the end of
   `build` and add three scripts:

   ```json
   "build": "vite build && node scripts/prerender.mjs production && node scripts/launch-check.mjs production",
   "launch-check": "node scripts/launch-check.mjs production",
   "publish": "node scripts/publish.mjs",
   "publish:setup": "node scripts/publish-setup.mjs"
   ```

3. **Your own deploy script** (e.g. `scripts/deploy.sh`): once
   `npm run publish` works, delete it.

Then run `npm run publish:setup`, commit everything, and try
`npm run publish -- --dry-run`.
