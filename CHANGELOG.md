# Changelog

All notable changes to Lodestar are documented here.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project aims to follow [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.11.0] — 2027-01-01

### Added
- **Categories for collections.** `categories: true` gives every category a page
  of its own, like `/shop/shirts`, or a list sets their order, names, text and
  addresses. For a shop, a team, a portfolio, or any other collection. See
  README → Pages → collection.

### Changed
- **Builds are several times faster** on sites with many pages, because six are
  written at once. `LODESTAR_PAGES_AT_ONCE=1` goes back to one at a time.
- A module no longer gets leftovers from its page (`items="[object Object]"`) as
  attributes in the HTML.

## [0.10.0] — 2027-01-01

### Added
- **Packages can bring a header and a footer**, chosen with `nav.style` and
  `footer.style`. The DeNile store theme in lodestar-pro-themes uses both. A
  `footer.style` that doesn't exist now stops the build, as `nav.style` does.

### Changed
- Changing only the query in an address, as a list's filters do, no longer jumps
  to the top of the page.

### Fixed
- A collection with no items yet, such as a shop that was just set up, no longer
  stops the build. It's a warning.

## [0.9.0] — 2027-01-01

### Added
- **Packages can add a build step and nav items.** `src/modules/pro*/vite.mjs`
  adds Vite plugins, and `src/modules/pro*/nav.js` adds components to the nav
  bar. The shop in lodestar-pro-modules uses both, to sign cart buttons and to
  show the cart link. See README → Premium add-ons.
- **A tool can change what's on a page**, such as a collection's items, and not
  only a module's settings. The Shop tab in lodestar-pro-modules uses it.

## [0.8.1] — 2027-01-01

### Fixed
- **Launch check called the podcast feed a broken link.** The feed is made after
  the check runs. It's still reported when `package.json` doesn't make it.
- 0.8.0 was tagged without its version number, so sites updated to it say 0.7.1.

## [0.8.0] — 2027-01-01

### Added
- **Packages can bring their own toolbox tabs.** A tab can show only on sites
  that use its module. The Podcast and Tour dates tabs in lodestar-pro-modules
  are the first. See README → Toolbox.
- **Tools can add to a config list safely** (`ctx.config`): only the new text is
  written, the file is checked before it's saved, and an addition can be undone
  until it's committed.
- Builds record when they were made (`import.meta.env.LODESTAR_BUILT_AT`), so a
  module can hide scheduled things until the next publish.

### Fixed
- **The toolbox ran off the right edge** in a narrow window.

## [0.7.1] — 2027-01-01

### Changed
- `npm run publish:setup` suggests the address you gave when you made the site,
  and doesn't store it a second time.

### Fixed
- **The Overview said "No live address set"** for sites whose address was given
  at setup. It only looked in `publish.config.js`. Production now uses
  `VITE_SITE_URL` from `.env.production` unless that file has its own `url`, and
  the card says when the real gap is that publishing isn't set up.

## [0.7.0] — 2027-01-01

Sites can now be updated: `npm run update` brings any site made with 0.6.0 or
newer up to the latest release without touching its content.

### For existing sites
- LodeStar now needs Node 22.12 or newer.
- SVGs can't be imported as Vue components any more unless you install
  vite-svg-loader yourself and add it to vite.config.js. SVG images are fine.
- New option: `logo.hideOverHero` in src/config/nav.js. See README → Logo.
- New module: `timeline`. See README → Timeline.
- To put existing docs in the menu, add src/config/pages/docs.js with
  `export const page = { slug: 'docs', name: 'Docs', view: 'docs' }` and
  register it in src/config/index.js.

### Added
- **`npm run update`** moves a site to the latest tagged release. It previews
  the changes, warns about LodeStar files you've edited and merges or keeps
  those edits, checks that the site builds, and makes one commit you can
  revert. See README → Update a site.
- **New sites record the exact commit** they were made from
  (`"lodestarCommit"` in `package.json`) as well as the version.
- **Launch check finds missing images**: an image file a page uses that isn't on
  the site, including `srcset`, video posters and inline backgrounds. It fails
  the check, so `npm run publish` asks before uploading. Before, a wrong file
  name went live as a broken image.
- **`timeline` module.** `basic` or `journey` (a year that rolls as you scroll,
  or a dial you drag through time), vertical or horizontal, contained or
  full-bleed. See README → Timeline; the template shows all eight at `/timeline`.
- **`nav.logo.hideOverHero`**: hide the nav's logo on the home page until you
  scroll past the hero, for heroes that already show it large. Works in every
  theme and nav style; `false` keeps the logo visible in a theme that hides it.
- **View site** at the top of the toolbox sidebar opens the site in a new tab.
- **Add-ons** in the toolbox: install or update Pro modules and Pro themes with
  a button. It downloads from GitHub with your own git sign-in, shows whether
  there's a newer version, and asks before replacing files you've edited.
- **More than one premium package.** Any `pro` or `pro-*` folder in
  `src/modules/` and `src/themes/` is picked up, so lodestar-pro-modules and
  lodestar-pro-themes can be installed side by side.
- **Pro themes.** Themes installed by lodestar-pro-themes into
  `src/themes/pro-themes/` are picked up by name, with their fonts, by the dev
  server, the build, the Theme tool and the launch check.
- **Theme rules.** An optional `<name>.rules.css` beside a theme file can
  restyle modules, not just recolor them. It loads before `custom.css`.
- **Overview** in the toolbox, now the page `/__tools` opens on: LodeStar
  version and the latest changelog entry; publishing (last publish, how the
  last attempt ended, commits not live yet, uncommitted and unpushed work);
  the live site (status, response time, SSL expiry, which commit it runs);
  content totals; the last launch check; recent commits.
- **`version.json`** uploaded with each publish (commit, time, LodeStar
  version), so the Overview can compare the live site with your last publish.

### Changed
- **Setup asks which folder to create the site in** and remembers the answer on
  this computer. It starts with `~/Sites` if there is one, otherwise next to the
  template as before. `--in <folder>` skips the question. A name that's already
  taken is now caught right away instead of after all the questions.
- `publish.log` records publishes that stop or fail too, with the step and
  the reason.
- The launch check saves its last run (with words and images per page) for
  the Overview, in `node_modules/.cache/lodestar-tools/`.
- `/__tools` always opens on the Overview instead of the last tool used.

### Removed
- `vite-svg-loader`, which nothing in LodeStar used. SVG images work as before.
  To import an SVG as a Vue component, install it in that site.

### Fixed
- The Overview showed a stray "null" for a site that isn't a git repo yet.
- **Docs weren't in the menu.** Setup now adds a docs page
  (`config/pages/docs.js`, `view: 'docs'`), so the link shows in the menu and
  footer and can be renamed or moved like any other page.
- **`/docs` was a 404 on a published site.** The build now writes a page for it.
- **Docs pages used the home page's title and canonical address**, which told
  search engines to ignore them. Each has its own now, with an optional
  `description:` in its frontmatter.
- **`npm install` could fail on a browser LodeStar doesn't use.** Puppeteer also
  downloaded `chrome-headless-shell`, and an interrupted download made every
  later install stop. `.puppeteerrc.cjs` now skips it.
- **`npm install` reported vulnerabilities** in build tools (none of them end
  up on a published site). Puppeteer is now version 26, which needs Node 22.12
  or newer.
- **Pages could slide sideways on phones.** The closed menu waited just off
  the right edge, where iPhones can drag to it. It now stays on screen, clipped
  shut, and its links can't be tabbed to until it opens.
- **Long code widened docs and row pages on small screens.** It now scrolls
  inside its own block.

## [0.6.0] — 2026-12-21

LodeStar 0.6.0: the dev toolbox (`/__tools`), launch check, one-command
publishing and the blog. From this release on, every new site records the
LodeStar version it was made from (`"lodestar"` in its `package.json`).

### Security
- **Theme editor save had no cross-site protection.** Any web page open in
  your browser could POST to it while `npm run dev` ran and rewrite
  `overrides.css`. Its endpoints now live behind the toolbox's checks:
  loopback only, Origin and Referer must be the toolbox, a custom header and
  a JSON body are required, and preflights and framing are refused.

### Added
- **Blog.** A `view: 'blog'` page lists Markdown posts from
  `src/content/<folder>/` (folder defaults to the slug, so the section can be
  renamed) with pagination, reading time, newer/older links, per-post SEO, an
  RSS feed and sitemap entries. Drafts and future-dated posts show in dev with
  a badge and are left out of the build entirely. `setup.mjs` asks whether a
  site needs one.
- **Launch check finds placeholder photo services**: images from
  picsum.photos, placehold.co, via.placeholder.com and similar now count as
  placeholder images, as well as the bundled `ph-…` files.
- **Publish**: `npm run publish` builds, runs the launch check and rsyncs
  `public/` to the server over SSH, refusing uncommitted work and asking
  about unpushed commits or failing launch-check items. `publish.config.js`
  holds the targets (SSH alias + folder + URL; no secrets). Optional staging
  target. Leaves `.well-known/`, `.htaccess` and `exclude` paths alone.
  Refuses shallow paths and empty builds. `npm run publish:setup` writes the
  config, finds your SSH key, prints the Forge and `~/.ssh/config` steps,
  and tests the connection with a fix for each kind of failure.
  `deploy/PUBLISHING.md` has the same steps by hand, plus how to add all this
  to a site made from an older Lodestar.
- **Publish tool** in the toolbox: git state, live launch check, confirm step
  with "publish anyway" for failures, dry run, live streamed output, last
  published. Runs `scripts/publish.mjs` itself.
- **Launch check**: pass/warn/fail rows for site URL, search-engine setting,
  placeholder images, SEO descriptions, alt text, broken internal links,
  contact form endpoint, sample blog posts, sample contact details and color
  contrast. Live in the toolbox (it visits every page; the sidebar shows the
  fail count) and printed at the end of `npm run build` from the prerendered
  HTML. `npm run launch-check [-- --strict | --json]` runs it alone.
  The template's sample posts are marked `sample: true`.
- **SEO review** tool in the toolbox: reviews any page as rendered,
  covering title and description length, canonical, robots, Open Graph and
  Twitter tags, JSON-LD, heading outline, alt text, word count and links,
  plus Google and social card previews. Click an item to highlight it on the
  page. Reads `VITE_SITE_URL` and `VITE_ROBOTS` from the build env files, so
  it reports what production will actually get.
- **Dev toolbox** at `/__tools`: one page with a sidebar of tools
  (`scripts/toolbox/`). It exists only under `npm run dev`, only answers this
  computer, and turns off with `export const tools = false` in
  `src/config/site.js` or `LODESTAR_TOOLS=0`.
- **Theme editor** at `/__theme` in dev: edit the active theme's color
  tokens live against the real site, check contrast, and save the changes to
  `src/themes/overrides.css` (`scripts/vite-plugin-theme-editor.mjs`).
- **Palette generator** in the theme editor: Shuffle builds a light or dark
  palette around `--primary` with contrast-checked text and accents; per-color
  locks and a back button.
- **Pagination** for any list: `usePagination()` (composables) and
  `<Pagination>` (components/ui). Numbered pages with the page in the
  URL (`?page=3`, scrolls to the list, collapses to "3 / 9" on phones),
  a "Load more" button, or endless scrolling with a button fallback and
  an optional cap. Focus follows the change for screen readers.
- `collectionGrid` takes `pageSize`, `pagination` ('pages' | 'more' |
  'endless') and `pageParam`. Off by default (`pageSize: 0`).
- **`before` / `after` on every section entry.** Siblings of `module`,
  holding section entries of their own (an array, or one entry). They
  render just ahead of / behind the module, outside it. A module can opt
  in to rendering `after` inside its own container with
  `defineOptions({ lodestarSlots: ['after'] })` and a
  `<slot name="after" />`; the config is the same either way. One level
  deep — slot modules don't get slots. Build-time module validation walks
  into slots too.
- **`strip` module** — a thin row of short uppercase labels (pillars,
  trust points), with `justify` (between/even/center/start) and `divider`
  (top/bottom/both/none). Inherits surrounding text/border tokens, so it
  works inside dark heroes.
- `chartHero` (pro) renders `after` inside the hero, pinned to the bottom
  and aligned to its container.
- **Site templates.** Setup now asks which template to start from
  (`--template <name>` skips the question). `standard` is the existing
  flow. New **`service`** template: a long-scroll home page (stacked hero
  with product shot, stats, feature grid, alternating feature rows,
  testimonials, pricing, FAQ, CTA) plus Features, Pricing, Customers
  (case-study collection), About and Contact pages, a "Get started" nav
  button, and Product/Company footer columns. Templates live in
  `templates/` and aren't copied into projects.
- **Calendar events from form pages.** A `form.calendar` config turns a
  form's date/time fields into an event: the submission email carries an
  "Add to calendar" Google Calendar link, and `offer: true` gives the visitor
  Google Calendar + `.ics` buttons on the thank-you screen. Supports `{field}`
  templates, all-day events, end time or duration, and past-midnight end times.
  New `components/ui/calendarEvent.js`.
- **Google Calendar endpoint for form events.** `calendar.endpoint` points a
  form at `deploy/google-calendar.gs`, an Apps Script web app that creates
  each submission's event on your Google Calendar. `calendar.includeIcs` adds a
  "Send me a calendar invite" checkbox (`includeIcsLabel` to reword it); when
  ticked, the visitor is added as a guest and Google sends them a real invite.
  The script validates dates, caps submissions per hour and honors the
  honeypot.
- **Formatted text in config.** Titles, subtitles, CTA/contact text and
  `body` paragraphs take inline markdown: `**bold**`, `*italic*`, `` `code` ``,
  `[links](/about)` and `==highlight==` (accent color, for two-tone titles via
  `--highlight-color`). Body paragraphs starting with `- `, `1. ` or `> ` render
  as lists/quotes. Internal links route client-side; external ones open in a new
  tab. Raw HTML stays off. New `RichText` component and
  `components/prose/richText.js`; `markdown-it` is now a direct dependency.
- **Scroll-spy in the main nav.** In-page nav links (`/#services`) highlight
  as their section scrolls into view, with `aria-current="location"`; the
  page's own link steps aside while one is lit, and the last section wins at
  the bottom of the page. The observer logic moved into
  `composables/useScrollSpy.js`, now shared with the docs `ScrollSpyNav`.
- **In-page links.** Sections take an `id` (next to `module`), as do features
  rows and `rows`-page rows, so nav links and CTAs like `/#services` can point
  at them. The router scrolls smoothly (instantly with reduced motion), offsets
  for the fixed header, waits for the target when arriving from another page,
  and restores the scroll position on back/forward. In-page nav links aren't
  marked active.
- **Features rows: `layout: 'statement'`.** A text-only, two-column row:
  label and a large title (optional `accent` line in the accent color) on the
  left; `lead`, `text` (one or more paragraphs) and a CTA on the right.
  `accent` also works on cards rows.

- **Bundled placeholder images** (`src/assets/placeholders/`). 30 abstract
  WebP placeholders (16:9, 3:2, 4:3, 1:1, 4:5 and neutral avatars, about
  220 KB total) replace every picsum.photos URL in the demo config, `setup.mjs`
  starter content and the service template, so builds and page views never
  depend on a stock-photo service. `asset()` falls back to the folder after
  `src/assets/images/`. `npm run placeholders -- --accent #hex` regenerates
  the set tinted to a brand color.
- **Placeholder report at build time.** The prerender ends with a list of
  every page still showing a placeholder image.

- **Features: more row content, cards rows and a dark tone.** Rows take
  `stats`, `quote`, and `points` as `{ title, text }` as well as strings.
  `layout: 'cards'` turns a row into a split heading over a grid of cards
  (numbered labels, icons, bullet lists pinned to the bottom, optional CTA).
  `tone: 'dark'` works per row (full-bleed band) or on the whole module, with
  an optional `--on-dark` text token. Grid cards gain `label`, `points` and
  image icons. Existing configs render as before.
- **Media: video, audio and PDFs.** Native players with no library
  (`components/media/`). Files go in the new `src/assets/media/` folder (copied
  to the build with a content hash, never inlined), or use a full URL. Video
  takes `poster`, WebVTT `captions`, `ratio`, `loop` and multiple `sources`;
  audio renders as a track card with `artist` and `artwork`; PDFs show as a
  link card or, with `display: 'inline'`, in the browser's viewer (link card
  only on phones). Starting one player pauses the others.
- **Video in the gallery.** A gallery's `images` can mix in video items
  (self-hosted, YouTube, Vimeo — the Media shape, plus `category`). Tiles show
  the poster or YouTube's thumbnail with a play badge (dark fallback if it
  fails to load); the lightbox plays the video immediately and stops it on
  next / previous / close. All four variants, filter chips and captions work
  as with photos; with `lightbox: false`, videos still open. Each video adds
  structured data. The build catches a video file or YouTube/Vimeo link
  added as a photo, a missing poster, and non-video types.
- **Lightbox:** ← / → are left to a focused video's own seek controls; Tab
  can reach a player and can no longer escape the overlay past a video's
  built-in controls; neighbors are preloaded only when they're photos.
- **Hero background video.** `video` on the hero's `center` and `overlay`
  variants: muted, looping, with the hero `image` as its poster and the
  variant's tint on top. Skipped entirely (nothing downloaded) for reduced
  motion and Data Saver, and on phones with `mobile: false`; `mobile` can also
  name a lighter file. Loads after the page, plays only on screen, has a pause
  button (`controls: false` hides it), and is never baked into the prerendered
  HTML. Logic lives in
  `components/media/useBackgroundVideo.js` for reuse. The build fails on a
  YouTube/Vimeo link, a missing file, or an unsupported variant.
- **YouTube and Vimeo embeds** (`type: 'youtube'` / `'vimeo'`) as click-to-load
  facades: a thumbnail and play button until clicked, so no player script or
  cookies on page load. Then `youtube-nocookie.com` or Vimeo with `dnt`. Paste
  any share link (watch, `youtu.be`, Shorts, unlisted Vimeo); a YouTube link's
  `?t=` sets the start. The facade is a real link, so it works without
  JavaScript. A failed thumbnail falls back to a plain panel.
- **Structured data for media.** Video and audio items emit schema.org
  `VideoObject` / `AudioObject` JSON-LD into the prerendered HTML, with
  absolute URLs from `VITE_SITE_URL`. New optional fields: `description`,
  `uploadDate`, `duration` (`'3:45'` or seconds, converted to ISO 8601).
- **`media` in prose pages.** `view: 'page'` pages and the `content` module
  take a `media` list placed with `after: N` like `images`, with `column`,
  `full-bleed` and `float-left` / `float-right` layouts.
- **`media` module** for home and `rows` pages: one featured video, or a 1–3
  column grid of tracks, clips or PDF cards, with `eyebrow` / `title` /
  `intro` / `surface`.
- **Build checks for media**: missing `title`, unknown type or layout, a file
  extension that doesn't match its type, non-`.vtt` captions or a missing
  `lang`, and local filenames that don't exist all fail the build.
Features: more row content, cards rows and a dark tone

### Changed
- **Theme editor moved into the toolbox** as its first tool (`/__tools#theme`).
  `/__theme` redirects there. `scripts/vite-plugin-theme-editor.mjs` and
  `scripts/theme-editor.html` are replaced by `scripts/toolbox/`.
- **CSP** in `deploy/nginx.conf.txt` adds `media-src 'self'` and `'self'` to
  `frame-src` so local video/audio play and inline PDFs render. Update the
  header on existing servers before using inline PDFs. `frame-src` also adds
  `https://www.youtube-nocookie.com` and `https://player.vimeo.com` for embeds.
- `deploy/.htaccess` sets `text/vtt` (and common video/audio types) so
  captions work on shared Apache hosts.
- **Images in prose pages.** `view: 'page'` pages and the `content` module
  take an `images` list with layout presets: `banner`, `float-left`,
  `float-right` (`size: 'sm'` for a drop-cap-style inline image), `portrait`
  (round, text follows the curve), `split`, `full-bleed` and `strip`. Place
  them with `after: N`; control cropping with `focus` and `ratio`. Phones get
  sensible fallbacks (medium/large floats stack, banners go 16:9). The build
  fails on a missing `alt` or an unknown layout.
- **Responsive images.** Photos in `src/assets/images/` are resized at build
  time to 480–2400px WebP (via `vite-imagetools`, never upscaled) and served
  with `srcset`; the lead banner loads eagerly with high fetch priority.
- **Gallery lightbox.** Gallery images open in a full-screen overlay
  (`components/ui/Lightbox.vue`): arrow keys and swipe to move (wraps
  around), Esc / backdrop / ✕ to close, focus kept inside while open and
  returned on close, page scroll locked, neighbors preloaded. On by default;
  `lightbox: false` turns it off. Images can set `full` (a larger file for the
  overlay) and `caption`.
- **Gallery filter, captions, intro.** `filter: true` shows category chips from
  each image's `category`; the lightbox steps through only the filtered set.
  `captions: true` prints captions on thumbnails. `intro` and `surface` props
  match the other section modules.
- **Gallery page** in the demo site (`config/pages/gallery.js`): a `rows` page
  with a masonry, filterable gallery.
- **Configurable form pages.** The `contact` view and `contact` module now
  take an optional `form` config — `fields`, `subject`, `endpoint`,
  `submitLabel`, `success` — plus page-level `eyebrow` / `title` / `intro`,
  so booking, quote or order forms are just another `view: 'contact'` page.
  Field types: text, email, tel, date, time, number, url, select, textarea,
  checkbox, with `half` for two-up rows. No config → the same name / email /
  message form as before.
- **Optional section-motion hook.** `SectionRenderer` now wraps each
  top-level page section in `components/pro/SectionMotion.vue` when
  lodestar-pro-modules (>= 0.3.0) is installed — same `import.meta.glob`
  pickup as the pro module registry and MegaNav, so projects without it
  are unchanged. Settings live in the new `config/motion.js` (off by
  default); a section can opt out or override with a `motion` key.
  RowLayout passes `nested` so modules inside columns are never wrapped.
- **Dev warning for missing images.** `asset()` now warns once per name
  in dev when a bare filename isn't in `src/assets/images/`, instead of
  silently passing it through to 404. Root-relative paths (`/og.png`)
  are left alone, since they point at `public/`.
- **`press` theme** — white, ink-black pill buttons, tight heavy Inter
  headlines, pink labels. Suggested by the `service` template.
- **Optional style tokens** in `_tokens.css` (button case/tracking/size/
  padding/radius, heading weight/tracking/leading, label color, nav link
  case/size/weight, text-logo weight/tracking/color, footer accent). Every
  one falls back to the previous hard-coded value, so existing themes are
  unchanged (checked pixel-for-pixel on a standard north site).
- `hero` variant **`stacked`**, and an optional `note` line under the hero
  buttons.
- `features` variant **`rows`** (alternating image + copy, with `label`,
  `points` and `cta` per item) and a `surface` prop.
- `nav.cta: { label, to }` — a button after the nav links.
- `flush: true` on a `rows`-page row removes the gap below it.
- `src/themes/active.css` is now `src/themes/overrides.css` and holds only
  per-site token tweaks (setup's accent override goes here). It's layered
  on top of the active theme and stays put when you switch.
  **Existing sites:** set `theme` in `config/site.js` to the theme your
  `active.css` imported, move any `:root` overrides from `active.css` into
  `overrides.css`, and copy over `scripts/vite-plugin-theme.mjs`,
  `src/themes/registry.js`, and the changes to `vite.config.js`, `main.js`
  and `App.vue`. For the Not Found page, copy `NotFoundView.vue`, the
  router/`useSeo.js`/`prerender.mjs` changes and the new `deploy/` files;
  `notFound` in `site.js` is optional (the view has defaults).

### Fixed
- **`overrides.css` had no effect.** The active theme loaded outside any cascade
  layer, and unlayered CSS always beats layered CSS, so the theme won over
  `overrides.css` (in `@layer theme`) no matter what. The theme plugin now
  wraps the theme in `@layer theme` too, so overrides win as documented.
- **Footer text on dark themes** was nearly invisible (Pulse: 1.3:1 contrast).
  The footer now takes its text color from the optional `--on-dark` token
  (already used by dark feature sections), falling back to `--bg`, so light
  themes are unchanged. Pulse sets `--on-dark`; documented in `_tokens.css`.
- **Prerender no longer fails on requests that never finish.** Each page waits
  for the app to render, then up to 5s for the network to go quiet. Stuck
  requests are named once and the page is saved anyway. Previously one slow
  third-party request (e.g. a placeholder image service) timed out the whole
  build after 30s without saying which.
- `itemDetail`'s facts box used `--surface-2` (the dark footer panel) with
  normal text color, so it was dark-on-dark in light themes. It now uses
  `--surface` with a border.
- `itemHero` reused HeroModule's `hero--split` class, but those styles are
  scoped to HeroModule, so the image stacked under the copy instead of
  sitting beside it. The split layout is now in `itemHero` itself.
- Footer grid assumed one link column; with more, the Contact column wrapped
  to a new row. It now sizes to however many columns `footer.js` has.
- The build's module check now covers modules used on `rows` pages.

## [0.5.0] — 2026-10-05

### Added
- **Logo layouts.** `logo` in `config/nav.js` places `brand.logoImage` as
  `inline`, `overhang` (hangs past the bar's bottom edge) or `tab` (on a
  backing plate hung from the top edge), with `height`, `mobileHeight`,
  `withText` (icon mark plus name) and `shrinkOnScroll`. Works with every
  nav style.
- **Footer logo.** The footer shows `brand.logoImageOnDark` if set,
  otherwise `brand.logoImage` on a light backing plate, otherwise the brand
  name. `logo` in `config/footer.js` sets `height`, `plate`, `plateColor`,
  `withText` and `show`. The `minimal` footer style now shows the logo too.
- Setup asks for an optional logo file (drag-and-drop paths work), copies
  it into `src/assets/images/`, and asks which layout to use.
- `src/assets/images/` now exists in the template.
- `setup.mjs` opens with a pixel-art LodeStar banner (`##` pixels, `**`
  shadow) and a welcome message. It falls back to a compact version on
  terminals narrower than 80 columns. Colors are skipped when output isn't
  a terminal or `NO_COLOR` is set.
- `src/themes/registry.js`: one place for each theme's label, Google
  Fonts link, recommended home sections and plain-English color names.
  Used by setup and the build.
- Setup asks whether the site needs a documentation section and explains
  how `/docs/<file-name>` pages work. Saying no removes the placeholder
  docs.
- Before the accent-override question, setup shows the chosen theme's
  colors (background, text, panels, accent, hover) with names, hex values
  read from the theme file, and color swatches. An invalid hex is re-asked
  instead of being silently dropped.

- **Not Found page** (`src/views/NotFoundView.vue`) for any URL that isn't
  a page, styled entirely by theme tokens, with wording in `notFound` in
  `config/site.js` and links to the nav's pages. Tagged `noindex`.
- The build writes `public/404.html` (the rendered Not Found page), and
  `deploy/.htaccess` and `deploy/nginx.conf.txt` serve it with a real 404
  status instead of sending every unknown URL to the app. Each keeps the
  old SPA fallback commented out for hosts where prerendering can't run.

### Fixed
- The `centered` nav style showed its links on the left; the rule pushing
  them right was outranked by the base nav rule. They now sit on the right.
- `theme` in `config/site.js` now actually controls the theme. Previously
  it was never read: the look came from an `@import` in `active.css` and
  fonts were hardcoded into `index.html` by setup, so editing `theme` did
  nothing. New `scripts/vite-plugin-theme.mjs` loads the named theme and its
  fonts at dev and build time, reloads the dev server when it changes, and
  fails the build on an unknown theme name.
- `/docs` was registered on every site. It's now only registered when
  `src/content/docs/` has at least one `.md` file.
- Unknown URLs silently redirected to the home page (with a 200 status).
  They now show the Not Found page.
- Docs pages weren't prerendered or included in `sitemap.xml`; they are now.

### Changed
- `src/themes/active.css` is now `src/themes/overrides.css` and holds only
  per-site token tweaks (setup's accent override goes here). It's layered
  on top of the active theme and stays put when you switch.
  **Existing sites:** set `theme` in `config/site.js` to the theme your
  `active.css` imported, move any `:root` overrides from `active.css` into
  `overrides.css`, and copy over `scripts/vite-plugin-theme.mjs`,
  `src/themes/registry.js`, and the changes to `vite.config.js`, `main.js`
  and `App.vue`. For the Not Found page, copy `NotFoundView.vue`, the
  router/`useSeo.js`/`prerender.mjs` changes and the new `deploy/` files;
  `notFound` in `site.js` is optional (the view has defaults).

## [0.4.0] — 2026-08-23

### Added
- **`collection` page type** — a listing page + one detail page per item,
  from a single `items[]` list (a shop, team roster, portfolio, whatever a
  project needs — not retail-specific despite the example). Router
  generates exactly two routes regardless of catalog size (`/shop` and
  `/shop/:itemSlug`); `scripts/prerender.mjs` expands `items[]` into real
  URLs at build time so every item gets its own prerendered page and
  sitemap entry like any other page. New `CollectionView`/`CollectionItemView`
  render `indexSections`/`itemSections` through the same `SectionRenderer`
  every other page type uses — `SectionRenderer` gained a `context` prop
  for threading `items`/`item` into whichever modules ask for them, so no
  parallel rendering system was needed for this.
- Three new base modules: `collectionGrid`, `itemHero`, `itemDetail` —
  deliberately domain-neutral (a `price` line is just an optional line
  under the item name, not retail-specific machinery). See
  `config/pages/shop.js` for a fully worked example.
- `collectionGrid` can group its listing by any field an item carries —
  `groupBy: 'category'`, `groupBy: 'author'`, whatever fits — sorted
  alphabetically by default, or pinned with `groupOrder: [...]`. Purely a
  display concern: still one route, one prerendered page; grouping
  doesn't touch routing, the sitemap, or validation.
- Build-time validation for collections: every item needs a slug, slugs
  must be unique within a collection, and (as with every other page)
  referencing an unregistered module fails the build with a clear message
  instead of shipping a broken page.
- Per-item SEO — an item can set its own `seo: { title, description }`;
  the router builds a synthetic page-shaped object for `useSeo.js` so item
  pages get correct title/meta/OG tags the same way every other page does.
- **`showInNav: false`** on any page — keeps it out of the nav's
  auto-derived link list while it still gets a real, crawlable URL (a
  privacy policy, terms of service). Doesn't apply if `nav.links` is set
  by hand — that list is already exactly what you wrote.

## [0.3.0] — 2026-08-16

### Added
- **`src/config/` split** — `site.config.js` is now a one-line stable
  re-export; the actual content lives in `config/site.js`, `nav.js`,
  `footer.js`, `home.js`, `pages/<slug>.js` (one file per page), and
  optional `modules/<name>.js` (sitewide module defaults, merged under a
  module instance's own props by `SectionRenderer`). Nothing importing
  `@/site.config.js` — including an installed `lodestar-pro-modules`
  package — needed to change. `setup.mjs` generates the split files for
  every new project. Adding a page is one file + one import/entry in
  `config/index.js` — deliberately not auto-discovered, since that file
  is also loaded by plain Node during the build (`scripts/prerender.mjs`),
  where `import.meta.glob` isn't available.
- **Mega-nav settings** — `trigger` (click/hover), `overlay` (floating vs.
  inline), `megaLayout` (wide/stacked), plus `hoverBg`/`hoverText`/`bgImage`/
  `iconPosition`, shared across the base nav styles too. See
  `lodestar-pro-modules`' own changelog for the mega-nav side of this.

## [0.2.0] — 2026-08-10

### Added
- **`sections` page type** — pages can now be built from an ordered list of
  modules (like the home page), not just prose. Set `view: 'sections'` and a
  `sections: [...]` array on a page — e.g. a standalone menu page. Backed by a
  new `ModuleView` and a shared `SectionRenderer` component that the home page
  now also uses.
- **Hero layout variants** — `minimal` (text-only), `overlay` (copy on a
  full-bleed image), and `panel` (floating copy card over a contained image),
  alongside the existing `center` and `split`. Set per-instance via the hero
  section's `variant` prop.
- **Gallery layout variants** — `masonry` (staggered heights), `carousel`
  (horizontal swipe strip), and `mosaic` (large first image + tiles), alongside
  the default `grid`. Set per-instance via the gallery section's `variant` prop.
- **SEO by default** — `npm run build` now runs `vite build` and then
  `scripts/prerender.mjs`, which writes `public/robots.txt` and
  `public/sitemap.xml` (from `VITE_ROBOTS`/`VITE_SITE_URL`), and visits every
  route from `site.pages` in a headless browser to write fully-rendered HTML to
  `public/<slug>/index.html` — real content for crawlers instead of an empty
  `#app` shell. Falls back gracefully (with a clear message) if no browser is
  available, trying a locally-installed Chrome/Brave/Chromium/Edge before
  giving up. `setup.mjs` now also asks for the production site URL.
- **Per-page title/meta/OG tags** — `site.config.js` gained a `seo` block
  (site-level defaults + optional per-page `title`/`description` overrides,
  right on the same page entries that already drive routing and nav).
  `composables/useSeo.js`, wired into the router, sets `<title>`, meta
  description, canonical link, and Open Graph/Twitter Card tags on every
  navigation — captured into the prerendered HTML above, so link-unfurlers
  (which mostly don't run JS) see the right tags too.
- **Premium add-on support** — `modules/registry.js` and `App.vue` use
  `import.meta.glob` to optionally pick up `modules/pro/registry.js` and
  `components/pro/MegaNav.vue` if a premium package (e.g.
  `lodestar-pro-modules`) has been installed into a project; resolves to
  nothing and changes nothing otherwise. `scripts/prerender.mjs` fails the
  build with a clear message if `site.config.js` references a module or nav
  style that isn't actually installed.
- **`.lodestar-template` marker** — `npm run build` in this repo (not a
  generated project) still runs `vite build` for a quick local check, but
  skips robots.txt/sitemap/page prerendering, which are meaningless for
  placeholder content that's never deployed. `setup.mjs` excludes the marker
  from every generated project.

### Security
- **Hardened deploy configs** — `deploy/.htaccess` and `deploy/nginx.conf.txt`
  now force HTTPS and set security headers: a Content-Security-Policy tuned to
  exactly what the template loads (self-hosted JS/CSS, Google Fonts, the Maps
  embed, the Formspree POST), HSTS, `X-Content-Type-Options`, `Referrer-Policy`,
  frame protection, and a restrictive `Permissions-Policy`.
- **Contact-form honeypot** — `ui/ContactForm.vue` adds an off-screen `_gotcha`
  field; filled submissions are silently dropped client-side and by Formspree.

All layout variants are pure CSS (no new dependencies) and documented in the
README and the reference `site.config.js`.

## [0.1.0] — 2026-06-23

First working version: a reusable Vue 3 + Vite starter that scaffolds a new
client site from a single interactive command.

### Added
- **Setup CLI** (`setup.mjs`) — dependency-free Node script that stamps out a
  new site into a sibling folder, asking for project name, brand, theme, nav
  style, pages, home-page sections, and contact details. Includes a `--yes`
  flag for a non-interactive default build.
- **Config-driven architecture** — a single commented `src/site.config.js`
  defines brand, theme, contact info, navigation, pages, footer, and the
  ordered list of home-page modules.
- **Theme system** — token-based themes (`src/themes/*.css`) with a documented
  variable contract in `_tokens.css`; switch by re-pointing `active.css`.
  Four themes: `north` (default, simple & modular — clean light + cobalt with
  monospace labels), `fresh` (service/professional), `pulse` (tech/SaaS), and
  `harvest` (food/restaurant).
- **Module library** — 12 swappable home-page sections wired through
  `src/modules/registry.js`: hero, features, stats, testimonials, gallery,
  menu, pricing, team, faq, map, contact, cta.
- **Configurable nav and footer** — `AppNav` supports classic / centered /
  minimal styles; `AppFooter` supports columns / minimal.
- **Shared contact form** — Formspree-backed `ui/ContactForm.vue` used by both
  the contact page and the contact module.
- **Asset resolver** — `composables/useAssets.js` maps bare filenames in config
  to bundled images and passes through full URLs.
- **Deploy helpers** — `deploy/.htaccess` (Apache/Bluehost) and
  `deploy/nginx.conf.txt` (Nginx/Forge) for SPA history-mode routing; build
  outputs to `/public`; `%VITE_ROBOTS%` toggles indexing via `.env.staging`
  and `.env.production`.

[Unreleased]: https://github.com/richtestani/lodestar/compare/v0.2.0...HEAD
[0.2.0]: https://github.com/richtestani/lodestar/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/richtestani/lodestar/releases/tag/v0.1.0
