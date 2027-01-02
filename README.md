# LodeStar — client-site starter kit

A reusable Vue 3 + Vite template for spinning up client marketing sites fast.
One command stamps out a new project with a theme, navigation, pages, and a
home page assembled from swappable modules — roughly 90% built, ready to fill in.

Builds to `/public` for the usual deploy workflow (Vite → `/public` →
Forge/Vultr staging, Bluehost production).

## Start a new site

```
node setup.mjs                      # interactive — asks folder, name, template, theme, nav, pages, contact
node setup.mjs --yes                # non-interactive, all defaults (handy for a quick look)
node setup.mjs --template service   # skip the template question (combines with --yes)
node setup.mjs --in ~/Sites         # folder to create the site in, without asking
```

### Site templates

The first real question is which **site template** to start from. A
template decides the starting pages, the home page's module list, nav
extras and footer columns, and suggests a theme. Both the theme and nav
style are still asked afterwards, so any template works with any theme.

| template   | pages | home page | suggested theme |
|------------|-------|-----------|-----------------|
| `standard` | About, Contact | the theme's recommended modules (or your own list) | your pick |
| `service`  | Features, Pricing, Customers (case-study collection), About, Contact | stacked hero + product shot → stats → feature grid → alternating feature rows → testimonials → pricing → FAQ → CTA | `press` |

`service` is aimed at a company selling a service or subscription, in the
style of modern creator-platform / SaaS sites. Home and Contact are kept out
of the nav links (the logo goes home; a **Get started** button goes to
Contact).

Templates live in `templates/<name>.mjs` and are only used by setup; the
folder isn't copied into generated projects. Once a site is generated there
is nothing template-specific left in it, only ordinary `src/config/` files.
To add one, copy `templates/service.mjs`; its header comment documents the
shape (`name`, `label`, `theme`, `navStyle`, `nav`, and a `build()` that
returns `homeSections`, `pages`, `homePage` and `footerColumns`).

It creates a **new folder** for the site, writes `src/config/*`
from your answers, sets the theme + matching Google Fonts, and prints next steps:

```
cd ~/Sites/your-site
npm install
npm run dev
```

**Where sites go.** Setup asks which folder to create the site in and offers the
one you used last time (saved in `~/.config/lodestar/setup.json`). The first
time, that's `~/Sites` if you have one, otherwise the folder `lodestar/` is in.

Keep this `lodestar/` folder as the master template; never deploy it directly.

**Versions.** Each new site records the LodeStar release it was made from as
`"lodestar"` in its `package.json` (from 0.6.0 on; the site's own `version`
starts at 0.1.0), and from 0.7.0 on the exact commit as `"lodestarCommit"`.
The toolbox overview shows the version, and updates start from it. Sites made
before 0.6.0 show as an unknown version. Releases are tagged (`v0.7.0`) and
listed in `CHANGELOG.md`.

## Update a site

Brings a site made with LodeStar 0.6.0 or newer up to the latest release:

```
npm run update -- --check            # see what would change
npm run update                       # update this site
npm run update -- ~/Sites/your-site  # from the LodeStar folder
```

Sites on 0.6.0 don't have the command yet, so do their first update from the
LodeStar folder. Commit the site's work first: the update is one commit of its
own, so `git revert` undoes it.

It lists the changes and asks before making any. Then it installs packages and
builds the site, and commits only if the build works. If not, it offers to put
everything back.

**Never touched:** `src/config/`, `src/content/`, `src/assets/`,
`src/themes/custom.css`, `src/themes/overrides.css`, `.env*`, the site's
`README.md`, and anything you added yourself. Pro modules and themes update
from Add-ons in `/__tools`.

**Everything else is LodeStar's.** If you edited one of those files, the update
warns you and keeps your work:

| Who changed the file | What happens |
|---|---|
| Only LodeStar | Updated |
| Only you | Your file stays |
| Both, in different places | Both changes are combined |
| Both, on the same lines | You pick one; both copies are saved in `lodestar-update/` |

Keeping yours means going without LodeStar's changes to that file until you
copy them over. To avoid that, restyle in `custom.css` rather than editing a
module or theme.

`package.json` keeps the scripts and packages you added. Updates only ever go to
tagged releases, never to unfinished work on `main`.

**Releasing LodeStar:** set `version` and `lodestar` in `package.json`, date the
`CHANGELOG.md` entry, merge, then tag that commit (`git tag v0.7.0 && git push
origin v0.7.0`). Sites can't see a release until it's tagged. A
`### For existing sites` list in the changelog entry is shown to everyone
updating past it.

## Config: `src/config/`

Everything about a site — brand, theme, contact info, navigation, pages,
footer, home page — lives in `src/config/`, split into small files so no
single one becomes unbearable to read or edit as a site grows (Laravel's
`config/` folder was the direct inspiration):

```
src/config/
  site.js       brand, theme, contact, social, SEO defaults
  nav.js        nav style, links, mega-nav settings (if using lodestar-pro-modules)
  footer.js     footer content and layout
  home.js       the home page — its nav/SEO entry (homePage) + its module list (homeSections)
  pages/        one file per other page — about.js, contact.js, ...
  modules/      optional — sitewide defaults for a specific module (see modules/README.md)
  index.js      assembles all of the above into the final `site` object
```

`src/site.config.js` still exists — it's now a one-line re-export of
`config/index.js` — because it's the stable import path every component,
the router, `useSeo.js`, and any installed `lodestar-pro-modules` package
already use. You'll never need to touch it; edit whichever file under
`config/` actually holds what you're changing.

**Adding a page:** create `config/pages/<slug>.js` (copy an existing one),
then add one import + one entry to the `pages` array in `config/index.js`.
That two-step isn't an oversight — `config/index.js` is also loaded by
plain Node during the build (`scripts/prerender.mjs`), not just by Vite, so
the auto-discovery trick used elsewhere in this codebase (`import.meta.glob`)
isn't usable here. `setup.mjs` does this wiring for you when it scaffolds
a new project.

Each page (and the home page) has an ordered list of modules:

```js
// config/home.js
export const homeSections = [
  { module: 'hero',     props: { title: '…', image: '…', primaryCta: {…} } },
  { module: 'features', props: { items: [ {icon,title,text}, … ] } },
  { module: 'cta',      props: { title: '…', cta: {…} } },
]
```

Reorder, remove, or duplicate entries freely. Unknown module names warn in dev.

**In-page links.** Give a section an `id` (next to `module`, not inside
`props`) and link to it from the nav or a CTA with `/#that-id`:

```js
// config/home.js
{ module: 'features', id: 'services', props: { … } }
// config/site.js nav
{ label: 'Services', to: '/#services' }
```

The page scrolls there smoothly (instantly with reduced motion), landing
below the fixed header, including from another page. Features rows and
`rows`-page rows take `id` too. In-page links aren't highlighted as the
active nav item by route, since they'd all match the home page. Instead, the
nav scroll-spies them: the link for the section in view gets `.is-active`
(styled like the active page link) and `aria-current="location"`, and the
home link steps aside while one is lit. At the very bottom of the page the
last linked section wins, so a short final section (Contact) still lights up.

## Pages

Each entry in `pages` picks a `view`:

- **`home`** — the home page; renders `homeSections`.
- **`page`** — a prose page (`content: { eyebrow, title, body: [...], cta }`).
- **`contact`** — a form page. With no extra keys it's the standard contact
  form. Give it `eyebrow` / `title` / `intro` and a `form` object to make any
  other form page — booking, quotes, catering orders — without a new view:

```js
// config/pages/booking.js  (+ an import and an entry in config/index.js)
export const page = {
  slug: 'booking', name: 'Booking', view: 'contact',
  eyebrow: 'Book a show', title: 'Bring live music to your venue',
  intro: 'Bars, clubs, private events — tell me about your night.',
  form: {
    subject: 'Booking inquiry',          // email subject line (Formspree _subject)
    // endpoint: 'https://formspree.io/f/…', // optional — defaults to contact.formspree
    submitLabel: 'Send inquiry',
    success: { title: 'Thanks!', text: "I'll get back to you within a couple of days." },
    fields: [
      { name: 'name',  label: 'Your name', type: 'text',  required: true, half: true },
      { name: 'email', label: 'Email',     type: 'email', required: true, half: true },
      { name: 'venue', label: 'Venue / event', type: 'text', required: true },
      { name: 'date',  label: 'Preferred date', type: 'date', half: true },
      { name: 'type',  label: 'Event type', type: 'select', half: true,
        options: ['Bar / club', 'Private event', 'Festival', 'Other'] },
      { name: 'message', label: 'Details', type: 'textarea', rows: 5 },
    ],
  },
}
```

  Field types: `text` · `email` · `tel` · `date` · `time` · `number` · `url` ·
  `select` · `textarea` · `checkbox`. Per field: `name` (the key sent to
  Formspree), `label`, `required`, `placeholder`, `half` (two-up on wide
  screens), `rows`, `options` (strings or `{ label, value }`), `min`/`max`,
  `autocomplete`, `value` (initial). Keep a field named `email` — Formspree
  uses it as the reply-to. Optional fields get an "(optional)" hint. The
  `contact` module takes the same `form` prop, so the same form can also sit
  as a section on any page.

  **Calendar events.** Add a `calendar` key to `form` and the date/time fields
  become a real calendar event — no backend:

```js
form: {
  // …fields with a `date` and a `time` (and optionally an end time)
  calendar: {
    title: 'Booking: {name} at {venue}',  // {field} inserts a field's value
    date: 'date', start: 'time',          // field names; no `start` → all-day
    duration: 180,                        // minutes — or end: 'endTime'
    location: '{venue}', description: '{message}',
    // timezone: 'America/New_York',      // pins the Google link to one zone
    // status: 'TENTATIVE',               // .ics status (default) or 'CONFIRMED'
    // notify: false,                     // skip the link in the email
    // offer: true,                       // show "Add to calendar" after submit
  },
}
```

  The email you receive gets an **Add to calendar** Google Calendar link (one
  click to drop the request on your calendar). With `offer: true` the visitor's
  thank-you screen shows Google Calendar and `.ics` buttons — the `.ics` opens in
  Apple Calendar, Outlook and anything else. Times are wall-clock ("8 PM where
  the event is"), and an end time earlier than the start rolls past midnight.

  **Real Google Calendar events and invites.** The link above still needs a
  click. To have each submission land on your Google Calendar by itself, deploy
  `deploy/google-calendar.gs` as an Apps Script web app (setup steps are at the
  top of the file, about 10 minutes) and add its URL:

```js
calendar: {
  // …title, date, start, duration…
  endpoint: 'https://script.google.com/macros/s/…/exec',
  includeIcs: true,                        // show "Send me a calendar invite"
  // includeIcsLabel: 'Email me an invite', // the checkbox's text
}
```

  Formspree still sends the email; the script creates the event on your
  calendar (grey while `status` is `TENTATIVE`). With `includeIcs`, a visitor
  who ticks the box is added as a guest, so Google sends them a genuine invite
  with Accept / Decline that updates if you reschedule. The email notes
  whether they asked for one. Leave out `contact.formspree` and the script is
  the whole submission. With `includeIcs` but no `endpoint`, ticking the box
  shows the visitor Google Calendar and `.ics` buttons after submitting.
- **`sections`** — a page built from modules, just like the home page. Give it a
  `sections: [...]` array. This is how you make, say, a standalone menu page:

```js
{ slug: 'menu', name: 'Menu', view: 'sections', sections: [
  { module: 'menu', props: { /* … */ } },
  { module: 'cta',  props: { /* … */ } },
]}
```

- **`collection`** — a listing page + one detail page per item, from a single
  `items[]` list — a shop, a team roster, a portfolio, whatever a project
  needs (not retail-specific despite the name). Router generates exactly two
  routes regardless of catalog size (`/shop` and `/shop/:itemSlug`), and
  `scripts/prerender.mjs` expands `items[]` into real URLs at build time so
  every item still gets its own prerendered page and sitemap entry, same as
  any other page. `indexSections` renders on the listing page with `items`
  threaded in; `itemSections` renders on each detail page with the single
  matched `item` threaded in — same module mechanism as `homeSections`, via
  `SectionRenderer`'s `context` prop. Only `slug` and `name` are required per
  item; the built-in `collectionGrid`/`itemHero`/`itemDetail` modules read
  `image`/`price`/`tagline`/`description`/`meta`/`cta` if present, skip what
  isn't there. See `config/pages/shop.js` for a fully worked example.

  `collectionGrid` can also group the listing by any field your items
  carry — `groupBy: 'category'` for a shop, `groupBy: 'author'` for a book
  list, whatever fits — no fixed "category" concept, and items don't need
  any new required field. Groups sort alphabetically by default; pass
  `groupOrder: [...]` to pin a specific order instead. Items missing the
  field land in an "Other" group. This is purely how the listing displays;
  it adds no pages.

  **Categories** give each group a page of its own, at `/shop/shirts`, with its
  own title and place in the sitemap. They work for any collection:

  ```js
  categories: true,              // a page for every value of `category`, in the order they appear
  categoryField: 'department',   // if your items use another field for it

  categories: [                  // or a list, to set the order and the details
    'Shirts',
    { name: 'Knitwear', slug: 'knits', description: 'Warm things.', image: 'knits.jpg',
      seo: { title: 'Knitwear', description: '…' } },
  ],
  ```

  An item's `category` can be a list, to be in several. A category that isn't in
  your list still gets a page, after the ones that are. Each page shows
  `indexSections` with only its own items, or `categorySections` if you want
  something different there. `collectionGrid` adds links between them
  (`showCategories: false` leaves them out). Renaming a category changes its
  address unless you give it a `slug`. A category and an item can't share an
  address, and the build says so if they do.

Nav links are derived from `pages`, so adding a page adds it to the nav — for
a collection, that's just its index page (`/shop`); individual items were
never nav entries. To keep a page out of the nav while it still gets a real,
crawlable URL (a privacy policy, terms of service), set `showInNav: false`
on it. Doesn't apply if `nav.links` is set by hand in `config/nav.js` — that
list is already exactly what you wrote.

## Formatting text

Titles, subtitles, CTA text and `body` paragraphs accept a little markdown:

| Write | Get |
|---|---|
| `**bold**` | **bold** |
| `*italic*` | *italic* |
| `` `code` `` | `code` |
| `[About us](/about)` | a link (internal links route without a page reload; `https://` links open in a new tab) |
| `==highlight==` | the phrase in the accent color |

`==highlight==` is how you get a two-tone title:

```js
title: 'Experience at the intersection of ==business and technology.==',
```

The color comes from `--highlight-color`, falling back to `--primary`; set it in
`overrides.css` to change it site-wide. In body text a highlight is also semibold
so it doesn't read as a link.

A `body` paragraph that starts with `- `, `1. ` or `> ` renders as a list or a
quote instead of a `<p>`, with items separated by `\n`:

```js
body: [
  'He has led initiatives across **AI**, **cybersecurity** and ERP modernization.',
  '- Enterprise technology strategy\n- Board and C-suite alignment\n- Global modernization',
],
```

A single `\n` inside an ordinary paragraph is a line break. Raw HTML is not
allowed. It is shown as text. The renderer lives in
`components/prose/richText.js`. Use `<RichText as="h2" :text="title" />` in
your own modules to get the same behavior.

## Docs (optional)

A documentation section for manuals, help centers or policies. Each Markdown
file in `src/content/docs/` becomes a page at `/docs/<file-name>`
(`getting-started.md` → `/docs/getting-started`), rendered with a sidebar of all
docs and an "on this page" list built from its `##`/`###` headings. `/docs`
redirects to the first doc. Set `title:`, `order:` and `description:` (for search
results) in each file's frontmatter.

The menu link comes from `src/config/pages/docs.js` (`view: 'docs'`). Change its
`name` to relabel it, its position in `config/index.js` to move it, or set
`showInNav: false` to hide it.

Setup asks whether a site needs docs. If not, it removes the placeholder docs,
and with no `.md` files in that folder the router doesn't register `/docs` at
all, so the URL behaves like any other unknown path. To add docs later, drop a
`.md` file in `src/content/docs/`, and add `pages/docs.js` for the menu link. Docs
pages are prerendered and listed in the
sitemap like every other page.

## Blog (optional)

A `view: 'blog'` page (see `src/config/pages/blog.js`) lists posts at `/blog`
and gives each one a page at `/blog/<file-name>`. Posts are Markdown files in
`src/content/blog/`, newest first, with frontmatter:

```md
---
title: How I rebuilt a WordPress site in Vue
date: 2026-12-14
description: One or two sentences for the listing, search results and link previews.
image: cover.jpg        # optional, from src/assets/images/
draft: true             # optional
---
```

**Renaming it.** `folder` defaults to the page's `slug`, so `slug: 'notes'`
moves the section to `/notes` and reads `src/content/notes/`. To change the URL
but keep the folder, also set `folder: 'blog'`. The nav label is `name`.

**Drafts and scheduled posts.** A post with `draft: true`, or a `date` still in
the future, shows in `npm run dev` with a badge so you can preview it, but the
build leaves it out completely: no listing entry, no page, and none of its text
in the bundle. Dates without a time mean midnight local time on the machine
that builds; add a time (`2026-12-20 09:00`) or an offset
(`2026-12-20T09:00-05:00`) to be exact. A scheduled post goes live with the
**first build after its date**, so if you post ahead, rebuild on a schedule
(for example a daily scheduled job on Forge that runs `npm run build`).

**Sample posts.** The two posts the template ships with have `sample: true` in
their frontmatter. The launch check flags them until you delete or rewrite them
(remove the line once a post is really yours).

The build also writes an RSS feed at `/blog/feed.xml` (needs `VITE_SITE_URL`)
and links it from every page, and lists each post in the sitemap. Options on the
page: `eyebrow`, `title`, `intro`, `perPage` (default 10), `readingTime: false`,
`backLabel`, `empty`, `seo`, `showInNav`.

## Themes

Four token-based base styles. A theme is just a set of CSS variables in
`src/themes/<name>.css`; no component touches color or fonts directly.

| theme   | for                              | look                         |
|---------|----------------------------------|------------------------------|
| north   | the default — simple & modular   | clean light + cobalt, mono labels |
| fresh   | service / trades / professional  | light + blue                 |
| pulse   | tech / SaaS / startup            | deep slate + indigo→cyan     |
| harvest | food / restaurant / cafe         | warm cream + serif           |
| press   | publishing / SaaS / service co.  | white, ink pill buttons, tight bold type, pink labels |

`north` is the default and is deliberately vertical-neutral: a single grotesk
family with monospace section labels, so it sits under any kind of business.
The other three are opinionated starting points for common verticals.

Switch any time by changing `theme` in `src/config/site.js`. Colors, type and
the theme's Google Fonts all follow, and the dev server reloads on save. A
small Vite plugin (`scripts/vite-plugin-theme.mjs`) does this: it loads
`src/themes/<theme>.css` and writes that theme's font `<link>` (from
`src/themes/registry.js`) into `index.html` at dev and build time. A theme name
with no matching file fails the build instead of quietly doing nothing.

Per-site tweaks such as a brand accent go in `src/themes/overrides.css`, which
layers on top of whichever theme is active and survives a switch.

**Pro themes.** lodestar-pro-themes installs themes into
`src/themes/pro-themes/`. They're picked up automatically: set `theme` to the
name, nothing else to wire. A theme in `src/themes/` wins over a pro one with the
same name.

**Themes that restyle modules.** A `<name>.rules.css` next to a theme file is
optional and holds ordinary CSS rules, for looks tokens can't reach. It loads
unlayered, before `custom.css`. Its selectors start with `:root:root` to beat
the modules' own scoped styles, so to override one in `custom.css`, copy its
selector as is.

### Toolbox (dev only)

With `npm run dev` running, open **`/__tools`** (the address is printed under
Vite's `Local:` line). It's one page with a sidebar of tools; each tool keeps
its state while you switch between them, and the sidebar collapses to icons.
**View site** at the top opens the site you're working on in a new tab.
The old `/__theme` address redirects to the Theme tool.

The toolbox exists only under `npm run dev`. It isn't part of `vite build` or
`vite preview`, nothing in `src/` imports it, and it switches itself off if
`NODE_ENV` is `production`. Its APIs only answer requests from this computer
(loopback address, `localhost`-style host name). Anything that saves or runs
something also needs the request's `Origin` to be the dev server and its
`Referer` to be a toolbox page, plus a header and a JSON body that a
cross-site form can't send. The toolbox refuses CORS preflights, and other
sites can't frame its pages. Refused requests are logged in the dev server's
terminal.

To turn it off, set `export const tools = false` in `src/config/site.js` (this
takes effect as soon as you save the file) or run `LODESTAR_TOOLS=0 npm run dev`.
When it's off, `/__tools` doesn't exist.

The code lives in `scripts/toolbox/`: `index.mjs` (the Vite plugin and
routing), `security.mjs` (the checks above), `shell.html` (the sidebar page),
`client.js` (the fetch helper that tool pages use) and `tools/<name>/` (each
tool's `server.mjs` API and `index.html` UI). To add a tool, make a folder
like `tools/theme/` and add it to `TOOLS` in `index.mjs`. `GET` actions read;
`POST` actions get the stricter checks.

**Tabs from a package.** An installed package can bring its own: LodeStar picks
up every `src/modules/pro*/tools/<name>/server.mjs`. It has the same shape as a
built-in tool, plus an optional `when(ctx)` that decides whether the site gets
the tab. The Podcast tab uses `when: (ctx) => ctx.config.uses('podcast')`, so it
appears once the module is used and doesn't depend on the theme. After updating
a package, restart `npm run dev` to load its new tabs.

**Changing config from a tool.** `ctx.config` (`config-edit.mjs`) adds to a list
or sets a value in a module's sitewide defaults. It follows imports and
`...spread` to the file the value is written in and changes only that text. The
new file is loaded and compared before it's saved, and a list put together by
code is refused. `undoItem` only takes back what `addItem` added, until it's in
a commit. For something on a page, such as a collection's items, start the path
with `ctx.config.onPage('shop', 'items')`.

#### Overview

The page `/__tools` opens on: where this site stands, without crawling
anything.

- **Publishing:** the last publish per target, how the last attempt ended
  (published, stopped at a check, or failed), commits that aren't live yet,
  and uncommitted or unpushed work.
- **Live site:** whether it responds and how fast, days until the SSL
  certificate expires, and which commit it's running (from the
  `version.json` each publish uploads), compared with your last publish. The
  address is `VITE_SITE_URL` in `.env.production`, which setup fills in; a `url`
  in `publish.config.js` overrides it. Checks start once publishing is set up.
- **Launch check:** the last run's result with its fails and warnings.
  **Run now** runs it here.
- **Content:** pages, collection items, posts (with drafts and the next
  scheduled one), docs, plus words and unique images from the last launch
  check. Also the theme and how many colors `overrides.css` changes.
- **Recent commits**, and the **LodeStar** version the site was made from
  with the latest changelog entry.

The last launch check run is kept in `node_modules/.cache/lodestar-tools/`,
so it survives restarting the dev server.

#### Theme

The site loads in a frame beside every color token from the contract, plus
the optional accents and any other color tokens the theme defines. Changes
show instantly. **Save** (or ⌘S / Ctrl+S) writes only what differs from the
theme into a marked block at the end of `overrides.css`, so the theme file is
never touched. The tool also has a page path field, Full/Desktop/Tablet/Phone
widths, **Hold to compare** against the theme's original colors, **Copy CSS**
for the `:root` block, and WCAG contrast ratios for the color pairs the site
actually uses. **Shuffle from Primary** builds a whole light or dark palette
around your brand color: neutrals are tinted toward its hue, and text and
accents are adjusted until they pass contrast. Lock any color to keep it
through shuffles; ↶ steps back.

#### Add-ons

Installs and updates the premium packages, **Pro modules** and **Pro themes**,
with one button each. It downloads the package from GitHub with this computer's
own git sign-in (HTTPS first, then SSH), so private repos work if `git clone`
does, and then runs the package's own `install.mjs`. It shows the installed
version and whether GitHub has a newer one, and asks before replacing files you
have edited. Commit the new files afterwards; they're part of the site.

Installing is off in the LodeStar template itself, so a premium package can't
end up in this repo by accident.

#### SEO review

Reviews any page as the browser actually rendered it. The page loads in a
frame, and the tool reads the live DOM after the app has mounted and
`useSeo.js` has run. Pick a page from the path box (every page, collection
item, blog post and doc is listed; drafts and scheduled posts are marked), type any path, or just click around in the frame.
It rescans on navigation and when you edit files.

- **Previews:** a Google result (title cut at about 600px, description at
  about 920px, the same way Google measures them) and social cards for
  Facebook/LinkedIn/iMessage and X.
- **Basics:** title and description with length warnings, canonical, robots,
  `lang` and viewport.
- **Social sharing:** the Open Graph and Twitter tags, with a table of
  every tag on the page.
- **Structured data:** JSON-LD blocks (invalid JSON is flagged) and any
  microdata.
- **Headings:** the outline, with a missing or extra H1 and skipped levels
  flagged.
- **Images:** alt text for every image, including missing alt, file-name alt
  and very long alt.
- **Content:** word count in `<main>` and links that have no text.

Click any heading, image or link in the report to highlight it on the page.
**Only issues** hides everything that passed.

Dev mode doesn't load `.env.production`, so canonical and `og:url` are
missing in dev and robots shows the raw `%VITE_ROBOTS%`. Instead of flagging
those, the tool reads `VITE_SITE_URL` and `VITE_ROBOTS` from
`.env.production` and `.env.staging` and reports what the build will use.
For example, it warns if the site URL is still example.com and fails if
production is set to `noindex`.

#### Publish

A button for `npm run publish`. It shows where the site goes, whether
everything is committed and pushed, and runs the launch check. **Publish**
asks you to confirm, with a "publish anyway" box when launch-check items
fail, then streams the build and upload live. **Dry run** shows what would
change on the server without changing it. If you close the page
mid-publish, the publish keeps going, since stopping rsync halfway would
leave half a site; reopen the tool to see how it ended. Without a
`publish.config.js` it explains how to set one up.

#### Launch check

One pass/warn/fail row for each thing to sort out before a site goes live:

| Row | Fails or warns when |
|---|---|
| Site URL | `VITE_SITE_URL` in `.env.production` is empty, still example.com, or not https |
| Search engines | production's `VITE_ROBOTS` says `noindex` |
| Placeholder images | any page still shows a bundled `ph-…` image, or a photo from a placeholder service (picsum.photos, placehold.co, …) |
| Missing images | a page uses an image file that isn't on the site: `<img>`, `srcset`, video posters and inline backgrounds. Images on other sites aren't checked |
| SEO descriptions | a page or post has no `seo.description` of its own |
| Image alt text | an image has no `alt` attribute (`alt=""` counts as decorative) |
| Internal links | a link goes to a page or file that doesn't exist |
| Contact form | a form has no endpoint (`contact.formspree` or its own `endpoint`) |
| Sample blog posts | a post marked `sample: true` (or one of the template's samples) is still there |
| Sample contact details | the phone is a 555 number or the email a sample address |
| Color contrast | a color pair the site uses is below 4.5:1 (same pairs as the Theme tool) |

In the toolbox it visits every page in a hidden frame, which takes a few
seconds. A red count on the sidebar shows how many rows fail. Click a page to
open it in SEO review, or a contrast row to open the Theme tool.

The same check prints at the end of **`npm run build`**, reading the
prerendered pages in `public/` instead of the dev server. It never fails the
build. Run it on its own with `npm run launch-check`, and add `--strict` to
exit with an error when anything fails, or `--json` for machine-readable output.
The code is in `scripts/launch-check/`: `rules.mjs` holds the page checks
(shared by the browser and the build), `index.mjs` the config and file checks,
and `contrast.mjs` the color math.

To make your own theme, copy a theme file, change the tokens listed in
`src/themes/_tokens.css` (that's the whole contract), and point `theme` at its
name. `_tokens.css` also lists **optional style tokens** (button case, radius
and size, heading weight and tracking, nav link case, label color, footer
accent). A theme that leaves them out looks exactly as before; `press` uses
them for its sentence-case pill buttons and tight headlines. Add an entry in `registry.js` if it needs different fonts.

## Modules

Drop-in home sections in `src/modules/`, wired up in `registry.js`:

`hero` · `features` · `stats` · `testimonials` · `gallery` · `menu` ·
`pricing` · `team` · `faq` · `map` · `contact` · `cta` ·
`collectionGrid` · `itemHero` · `itemDetail` (see Pages → collection) ·
`media` (video, audio and PDFs; see Media) · `timeline` (see Timeline)

Add your own: build a `*.vue` that reads props, register it in `registry.js`,
reference it in `homeSections`.

Want a module's settings to default the same way everywhere unless a specific
instance overrides them? See `src/config/modules/README.md` — optional,
most modules don't need it.

Four modules ship with layout **variants**, set per-instance via a `variant`
prop in the section's `props`:

- **hero** — `center` (default) · `split` · `minimal` · `overlay` · `panel` · `stacked`
  (`stacked`: centered copy with the image framed below it, like a product
  screenshot; with no image it becomes a compact centered page header). Any
  variant also takes an optional `note`, a small line under the buttons.
  `center` and `overlay` take a background `video`; see Hero video.
- **features** — `grid` (default) · `rows` (one feature per row, image and
  copy alternating sides; items can also carry `label`, `points: []` and `cta`).
  `surface: true|false` overrides the tinted band (on for grid, off for rows).
  Grid cards also take `label` and `points` (bullets pinned to the card's
  bottom); an `icon` can be a glyph or an image path. In `rows`, `points` can
  be strings or `{ title, text }`, and a row can add `stats: [{ value, label }]`
  and `quote: { text, cite }`. A row with `layout: 'cards'` is full width: a
  split heading (label + title left, `text` right; `\n` in the title breaks
  the line) and its `points` as cards `{ label, icon, title, text, points }`,
  with `numbered: true` for 01 / 02 / … labels and `columns` to override the
  per-row count. Image rows alternate sides, counting only image rows;
  `textSide: 'left' | 'right'` pins one, and the pattern continues from it.
  `layout: 'statement'` is a text-only two-column row: label + large title
  (with an optional `accent` second line in the accent color) on the left,
  `lead`, `text` (string or array of paragraphs) and `cta` on the right.
  `tone: 'dark'` on a row gives it a full-bleed dark band; on
  the module, it puts the whole section on the dark panel. Dark text uses the
  optional `--on-dark` token (near-white by default).
- **gallery** — `grid` (default) · `masonry` · `carousel` · `mosaic`
  Click any image to open it in a full-screen **lightbox** (← / → or swipe to
  move, Esc or backdrop to close; `lightbox: false` turns it off). Images take
  `{ src, alt, caption, category, full }`: `full` is an optional larger file
  for the lightbox, `caption` shows in the lightbox (and on the thumbnail with
  `captions: true`), and `filter: true` adds category chips built from
  `category`. Also `intro` and `surface: false` (no tinted band).

- **timeline** — `basic` (default) · `journey`, each vertical or horizontal; see
  Timeline below.

**Video in the gallery.** A gallery's `images` list can mix in videos:
self-hosted, YouTube or Vimeo, in the same shape as Media items. Tiles get
a play badge and the video plays in the lightbox. See Media → Video in the
gallery.

**Gallery page.** A full-page gallery is just a `rows` page holding one
`gallery` module; see `src/config/pages/gallery.js`. The lightbox is also its
own component (`components/ui/Lightbox.vue`) if a custom module needs one.

**Nav button.** `cta: { label, to }` in `config/nav.js` adds a button after the
links ("Get started"), at the end of the drawer on mobile. Base nav styles
only; the pro mega nav doesn't read it.

**Flush rows.** On a `rows` page, `flush: true` on a row removes the gap below
it, so full-width section modules stack edge to edge like on the home page.

### Timeline

A company history, a process, a roadmap. Three settings combine into eight
layouts:

```js
{ module: 'timeline', props: {
    variant:   'journey',     // basic | journey
    direction: 'horizontal',  // vertical | horizontal
    width:     'full-bleed',  // contained | full-bleed
    eyebrow: 'Our story', title: 'Twelve years at the bench',
    items: [
      { date: '2014', title: 'A borrowed bench', text: 'It began with…', image: 'bench.jpg', alt: 'The first bench' },
      { date: 'Spring 2017', title: 'The first shop', cta: { label: 'Visit us', to: '/contact' } },
      { date: 'Today', title: 'Still small' },
    ],
}}
```

| | `vertical` | `horizontal` |
|---|---|---|
| **`basic`** | A line fills in as you scroll. Contained: cards either side of it. Full-bleed: edge-to-edge rows, picture opposite copy. | Cards along a line: swipe, drag, arrows or click. Full-bleed runs off the edge of the screen. |
| **`journey`** | A big year stays put and rolls through the years as you scroll. Contained: a clickable index beside the story. Full-bleed: each picture fills the screen. | A dial you drag through time, spaced by the real years between stops. Contained: a panel. Full-bleed: the picture fills the band. |

`vertical` is the safer pick for more than about eight items or long text.
The defaults are `basic`, `vertical` and `contained`.

- **Items** take `date`, `title`, `text`, `image`, `alt`, `focus` (what to keep
  when the image is cropped, e.g. `'top'`) and `cta`. All optional; `title` and
  `text` accept the usual markdown. An item with no image keeps the previous
  one on screen in the picture-backed journeys.
- **Dates** can be anything. When every item has a year (`'2014'`, `'Spring
  2017'`, `'1960s'`, or `'Today'` for this year) and they run in order, oldest
  or newest first, journeys count through the years. Otherwise (`'Phase 1'`)
  they show each date as written. Give an item `year: 2014` to place it when
  its `date` has no year in it.
- `scale: 'even'` spaces the dial's stops equally instead of by time.
- `tone: 'dark'` puts the section on the dark panel; `surface: true` tints it.
- With reduced motion on, changes jump instead of gliding.

`src/config/pages/timeline.js` shows all eight layouts at `/timeline`.

### Pagination

Long lists can be split three ways: numbered pages, a "Load more"
button, or endless scrolling. `collectionGrid` takes it as props:

```js
{ module: 'collectionGrid', props: { title: 'Shop', pageSize: 12, pagination: 'pages' } }
```

- `pagination: 'pages'` (default): `‹ Previous 1 2 3 … 9 Next ›`, with
  the page in the URL (`/shop?page=3`). Reload, Back and shared links
  land on the same page. Changing page scrolls to the top of the list,
  below the nav. On a phone it collapses to `Previous 3 / 9 Next`.
- `'more'`: a "Load more" button that adds the next `pageSize` items.
- `'endless'`: loads the next batch as the visitor nears the end. The
  button stays as a fallback for keyboard users.
- `pageSize: 0` (default) shows everything. Two paginated lists on one
  page need different `pageParam`s (`'page'` by default).

Both pieces work in any module or view:

```vue
<script setup>
import { usePagination } from '@/composables/usePagination.js'
import Pagination from '@/components/ui/Pagination.vue'

const pager = usePagination(() => props.items, { mode: 'pages', pageSize: 12 })
</script>

<template>
  <ul :id="pager.id">
    <li v-for="it in pager.visible" :key="it.slug">…</li>
  </ul>
  <Pagination :pager="pager" />
</template>
```

`usePagination(items, { mode, pageSize, param, id, autoLoads })` returns
`visible`, `page`, `pageCount`, `total`, `start`/`end`, `hasMore`,
`goTo(n)`, `next()`, `prev()`, `more()` and `reset()` (call it when a
search or filter changes the list). Every option can be a value, a ref
or a getter, so module props pass straight through. `autoLoads` caps
endless loading so the footer stays reachable.

`<Pagination>` takes `siblings` (page numbers either side of the
current one, 1), `align` (`center` · `start` · `between`),
`showStatus`, and the text: `prevLabel`, `nextLabel`, `pageLabel`,
`moreLabel`, `statusFormat` (`'Showing {start}–{end} of {total}'`;
also `{page}`, `{pages}`).

Accessibility: page numbers are real links with `aria-current="page"`.
After a page change or "Load more", focus moves to the list, or to the
first new item, so screen readers hear the change. Mark items
`data-pager-item` when they sit inside groups or wrappers. The status
line is announced politely.

Prerendering builds the first page only. Endless loading never runs
while prerendering.

## Premium add-ons

Advanced modules, nav styles and themes don't live in this repo. They ship in
two packages, and a project only has them once you install them there:

- **`lodestar-pro-modules`**: parallax, charts, tour dates, podcast and more,
  the full mega nav, and section motion.
- **`lodestar-pro-themes`**: the lowlight, solara, vector and concourse themes,
  with the modules built for them.

**Installing:** run `npm run dev`, open `/__tools`, go to **Add-ons** and press
**Install**. Or, from a clone of either package:
```
node install.mjs /path/to/your-site
```
Then use a module by name in `homeSections`, set `nav.style: 'mega'`, or set
`theme` in `src/config/site.js`.

**How it plugs in:** each package has its own folder, `pro/` or `pro-themes/`,
under `src/modules/` and `src/themes/` or `src/components/`.
`modules/registry.js`, `App.vue`, the theme lookup and the build look for those
folders (`pro` or `pro-*`) and use what they find. With nothing installed,
everything behaves exactly like the base template.

A package can also bring:
- `vite.mjs`, a build step: `export default ({ root }) => [plugin]`.
- `nav.js`, things for the nav bar: `export const navItems = [Component]`. They
  show after the links, and beside the menu button on a phone.
- `frame.js`, a header or footer of its own: `export const headers = { store: Component }`
  and `footers`, used when `nav.style` or `footer.style` names one. List the
  names in its `manifest.js` as `PRO_HEADERS` and `PRO_FOOTERS`, so the build
  knows them.

Restart `npm run dev` after installing or updating a package that has either.

If a page or nav config references a premium module/style that isn't
installed, `npm run build` fails with a clear message rather than shipping a
page with a silently-missing section or a silently-downgraded nav.

## Logo

Set `brand.logoImage` in `src/config/site.js` to a file in
`src/assets/images/` (SVG or PNG work best) and it replaces the brand name in
the nav. Setup asks for one and copies it in for you; you can drag the file
into the terminal. How it sits is `logo` in `src/config/nav.js`:

| `display`  | look |
|------------|------|
| `inline`   | fits inside the bar (default) |
| `overhang` | larger, hangs past the bar's bottom edge |
| `tab`      | overhang on a backing plate hung from the top edge; legible over any hero image |

Options: `height` (px; default 36 inline, 96 otherwise), `mobileHeight` (default
about two thirds of `height`), `withText: true` to show `brand.logoText` beside
the image (an icon mark plus the name), and `shrinkOnScroll` (default true):
overhang and tab logos tuck back into the bar once the page scrolls, on a
sticky nav. Every layout works with every nav style; with `centered`, a tall
overhang or tab covers the middle of the hero's top edge, so lower `height` or
leave room there.

**Hiding it over the hero.** If the home page's hero already shows the logo or
the name large, set `hideOverHero: true` and the one in the nav stays hidden
until you scroll past the first section. It fades in there, and other pages
always show it. It works with an image or a text logo, in every nav style and
theme, and needs a sticky nav. `hideOverHero: false` does the opposite: the logo
always shows, even in a theme that hides it by itself (vector, over a
`lightGrid` hero with a logo).

**Footer.** The footer sits on a dark panel, so it uses
`brand.logoImageOnDark` (a light version of the logo) when you set one.
Otherwise it shows `brand.logoImage` on a light backing plate so a dark logo
stays readable, and with no image at all it shows the brand name as text. The
`minimal` footer style shows the logo centered above the legal line whenever
there's an image. Options are `logo` in `src/config/footer.js`: `height`
(default 44), `plate` (force the backing plate on or off), `plateColor`,
`withText` and `show: false` to leave the logo out.

## Images

Put files in `src/assets/images/` and reference them by filename in the config
(`image: 'hero.jpg'`). Full URLs pass through untouched. Resolution is handled by
`src/composables/useAssets.js`.

Photos (jpg, png, webp, avif) are resized at build time into 480 / 960 / 1600 /
2400px WebP versions (never upscaled) via `vite-imagetools`, so you can drop in
a full-size camera or phone photo without shipping megabytes. Images in prose
pages use these automatically through `srcset`; the widths live in
`useAssets.js`. SVG and GIF are left as-is.

### Placeholder images

Starter and demo content uses bundled placeholders from
`src/assets/placeholders/`: abstract gradients in five shapes plus neutral
avatars, so a build never reaches out to a stock-photo service.

| Shape | Files | Size |
|---|---|---|
| 16:9 (heroes, parallax) | `ph-wide-01` … `04` | 1920×1080 |
| 3:2 (photos, case studies) | `ph-photo-01` … `04` | 1500×1000 |
| 4:3 (cards, features, products) | `ph-card-01` … `06` | 1200×900 |
| 1:1 (galleries) | `ph-square-01` … `06` | 1000×1000 |
| 4:5 (portrait tiles) | `ph-portrait-01` … `04` | 1200×1500 |
| 1:1 (team) | `ph-avatar-01` … `06` | 600×600 |

All are `.webp`, about 220 KB for the whole set. Reference them like any image
(`image: 'ph-card-02.webp'`). `asset()` checks `src/assets/images/` first, then
this folder.

- **Tint them to the brand:** `npm run placeholders -- --accent #3fc1b4`
  regenerates the set around that color. With no `--accent` you get the neutral
  default set. Output is deterministic.
- **The build tells you what's left:** `npm run build` ends with a list of
  every page still showing a placeholder, so none ship by accident.
- **When you're done**, replace them with real files in `src/assets/images/`
  and delete `src/assets/placeholders/`. Anything still pointing at a deleted
  placeholder gets the usual dev warning.
- They're abstract on purpose: nothing to license if Lodestar is
  redistributed, and no photos of real people standing in for someone's team.

### Images in prose pages

A `view: 'page'` page (and the `content` module) takes an `images` list.
Each image picks a layout preset:

```js
content: {
  title: 'About Elle',
  body: ['First paragraph…', 'Second…', 'Third…'],
  images: [
    { src: 'stage.jpg', alt: 'Elle on stage at The Pour House', layout: 'banner', focus: 'top' },
    { src: 'headshot.jpg', alt: 'Elle smiling', layout: 'portrait', size: 'sm' },
    { src: 'crowd.jpg', alt: 'A packed room', layout: 'full-bleed', after: 2, caption: 'Live in Raleigh' },
  ],
}
```

| layout        | what it does |
|---------------|--------------|
| `banner`      | across the text column. With no `after` it heads the page, above the title |
| `float-left` / `float-right` | text wraps around it. `size: 'sm'` is drop-cap scale |
| `portrait`    | round crop, text follows the curve; made for headshots |
| `split`       | image in one column, all the text in the other (`side: 'right'` to flip); stacks on phones |
| `full-bleed`  | breaks out to the full window width between paragraphs |
| `strip`       | a row of small images: `{ layout: 'strip', items: [{ src, alt }, …] }` |

Options: `size` (`sm` · `md` · `lg`, for floats and portrait), `after: N`
(place after paragraph N; default is before the first), `caption`,
`ratio`, `focus`.

**Cropping.** Every layout has a default shape (banner 21:9, 16:9 on phones;
floats 4:5; portrait and strip square; full-bleed 16:9) and the photo fills it,
trimming the edges. You never need to crop images by hand first, but you do
control what's kept:
- `focus` moves the crop window: `'top'` for faces in a portrait-format photo,
  `'left'`, `'bottom'`, or exact coordinates like `'50% 20%'`.
- `ratio` changes the shape (`'3/2'`, `'1'`, `'16/9'`), or `'natural'` for no
  crop at all.

`alt` is required: the build fails on a missing one (use `alt: ''` for a purely
decorative image) or an unknown layout name.

## Media

Video, audio and PDFs use the browser's own players: no library, and keyboard,
screen-reader and picture-in-picture support come for free. Put files in
`src/assets/media/` and reference them by filename; full URLs (a video CDN,
S3, Bunny) pass through. Posters and cover art can live in either
`src/assets/media/` or `src/assets/images/`.

Every item has a `type`, a `src` (or for YouTube/Vimeo, a `url`) and a
`title` (the accessible name, and the link text for a PDF):

```js
{ type: 'video', src: 'promo.mp4', title: 'Spring tour promo',
  poster: 'promo.jpg',                       // shown before play
  captions: [{ src: 'promo.en.vtt', lang: 'en', label: 'English' }],
  caption: 'Filmed at The Pour House' }      // text under the player

{ type: 'audio', src: 'single.mp3', title: 'Neon Rain', artist: 'Elle Sera', artwork: 'neon-rain.jpg' }

{ type: 'pdf', src: 'rider.pdf', title: 'Stage plot & tech rider',
  description: '2 pages · updated March 2026', display: 'inline' }

{ type: 'youtube', url: 'https://youtu.be/dQw4w9WgXcQ', title: 'Live at The Pour House' }

{ type: 'vimeo', url: 'https://vimeo.com/76979871', title: 'Studio session', poster: 'studio.jpg' }
```

| type    | options |
|---------|---------|
| `video` | `poster`, `captions` (WebVTT `.vtt` only), `defaultCaptions: true` (show the first track without the viewer turning it on), `ratio` (`'16/9'` default, `'9/16'` for vertical phone video, `'natural'`), `loop`, `sources` (several encodings, best first: `[{ src: 'clip.webm' }, { src: 'clip.mp4' }]`) |
| `audio` | `artist`, `artwork` (square image) |
| `pdf`   | `display`: `'link'` (default, a card that opens it in a new tab) or `'inline'` (the browser's PDF viewer in the page, with the card underneath), `description`, `height` (inline viewer, default `min(80vh, 900px)`) |
| `youtube` / `vimeo` | `url` (paste the link from the Share button; watch, `youtu.be`, Shorts and unlisted Vimeo links all work) or `id`, `poster` (your own thumbnail), `start` (seconds; a YouTube link's own `?t=90` also works), `ratio` (`'9/16'` for Shorts) |

Shared: `caption`, and for search engines `description`, `uploadDate`
(`'2026-03-14'`) and `duration` (`'3:45'` or seconds). See Structured data below.

**YouTube and Vimeo** load as a thumbnail with a play button; the real player
loads only when it's clicked. A normal YouTube embed pulls in over 500KB of
script and sets cookies on page load, for every video, watched or not; here
nothing from YouTube or Vimeo runs until someone presses play, and then it
comes from YouTube's privacy-enhanced domain (`youtube-nocookie.com`) or with
Vimeo's do-not-track flag. The thumbnail is a real link to the video, so it
still works with JavaScript off. YouTube supplies a thumbnail automatically;
set `poster` to use a better frame of your own (and make no request to Google
until the click). **Vimeo has no public thumbnail URL, so give Vimeo videos a
`poster`**, otherwise they show a plain dark panel with the title. Captions
for embeds are turned on in YouTube or Vimeo, not here.

**In a prose page** (`view: 'page'`, and the `content` module), add a `media`
list next to `images`. Placement works the same: `after: N` puts it after
paragraph N, and with both an image and media at the same spot the image comes
first. Layouts: `column` (default, the text width), `full-bleed`,
`float-left` / `float-right` with `size: 'sm' | 'md' | 'lg'`. Floats suit
audio cards and short clips; on phones they stack full-width.

```js
content: {
  title: 'New music',
  body: ['First paragraph…', 'Second…', 'Third…'],
  media: [
    { type: 'video', src: 'studio.mp4', title: 'In the studio', poster: 'studio.jpg', after: 1 },
    { type: 'audio', src: 'single.mp3', title: 'Neon Rain', layout: 'float-right', after: 2 },
  ],
}
```

**As a section,** use the `media` module on the home page or a `rows` page.
`columns: 2` or `3` makes a grid (phones always get one column); a single
audio track or PDF sits at text width instead of stretching:

```js
{ module: 'media', props: {
    eyebrow: 'Music', title: 'Listen', columns: 2, surface: true,
    media: [
      { type: 'audio', src: 'neon-rain.mp3', title: 'Neon Rain', artist: 'Elle Sera', artwork: 'neon-rain.jpg' },
      { type: 'audio', src: 'low-tide.mp3',  title: 'Low Tide',  artist: 'Elle Sera', artwork: 'low-tide.jpg' },
    ] } }
```

**In a `.md` doc or your own component,** use the player directly:
`<MediaEmbed :item="{ type: 'pdf', src: 'rider.pdf', title: 'Tech rider' }" />`
(import from `@/components/media/MediaEmbed.vue`).

**Behaviour.** Starting one video or track pauses any other on the page; an
embedded YouTube/Vimeo video goes back to its thumbnail when something else
starts.
Videos load only their first few KB (duration and size) and audio loads
nothing until play is pressed, so a page of ten players costs about what a
page of ten images does. Inline PDFs show only the link card on phones: most
mobile browsers draw just the first page inside a frame, which looks broken.

**Structured data.** Each video and audio item adds schema.org JSON-LD
(`VideoObject` / `AudioObject`) beside its player, captured into the static
HTML at build time, so search engines know what's on the page. URLs are made
absolute from `VITE_SITE_URL` in `.env.production`. Google only shows a video
in video results when it has a thumbnail and an `uploadDate`, so set
`uploadDate` on videos you want found (YouTube and posters cover the
thumbnail). A Vimeo video without a `poster` gets no structured data.

**Build checks.** The build fails on a missing `title`, an unknown `type`,
layout or `display`, a file whose extension doesn't match its type, captions
that aren't `.vtt` or have no `lang`, a bare filename that isn't in
`src/assets/media/` or `src/assets/images/`, a YouTube/Vimeo link that isn't a
video (a channel page, say), and a malformed `start`, `uploadDate` or
`duration`.

**Preparing files.** Keep video small for the web: H.264 MP4 at 1080p or
720p, `+faststart` so playback starts before the download finishes. With
ffmpeg:

```
ffmpeg -i input.mov -c:v libx264 -crf 23 -preset slow -vf "scale=-2:1080" -c:a aac -b:a 128k -movflags +faststart promo.mp4
```

Anything long or heavily watched belongs on a video host or CDN rather than
your server; point `src` at its URL and add the host to `media-src` in the
CSP (see `deploy/nginx.conf.txt`). Convert `.srt` captions to `.vtt` with any
subtitle tool, or `ffmpeg -i promo.srt promo.en.vtt`.

**Servers.** `deploy/nginx.conf.txt`'s CSP allows `media-src 'self'`, and
`frame-src` allows `'self'` (inline PDFs) plus `youtube-nocookie.com` and
`player.vimeo.com` (embeds). Nginx and Apache both serve
byte ranges for static files, which is what makes seeking work. Captions must
be served as `text/vtt`; `deploy/.htaccess` sets that for Apache, and the
nginx file shows the line to add if an older `mime.types` lacks it.

### Video in the gallery

A gallery can hold videos alongside photos, or nothing but videos (a page of
music videos, say), using the same grid variants, filter chips, captions and
lightbox. Add items in the Media shape to the gallery's `images` list; anything
without a `type` is a photo, exactly as before:

```js
{ module: 'gallery', props: {
    title: 'Music videos', variant: 'grid', filter: true, captions: true,
    images: [
      { type: 'youtube', url: 'https://youtu.be/…', title: 'Neon Rain (official video)', category: 'Videos', uploadDate: '2026-03-14' },
      { type: 'vimeo',   url: 'https://vimeo.com/…', title: 'Low Tide (live)', poster: 'low-tide.jpg', category: 'Live' },
      { type: 'video',   src: 'soundcheck.mp4', title: 'Soundcheck', poster: 'soundcheck.jpg', category: 'Live' },
      { src: 'stage.jpg', alt: 'Elle on stage', category: 'Photos' },
    ],
} }
```

- **Tiles** show the `poster`, or YouTube's own thumbnail. Self-hosted and
  Vimeo videos need a `poster` (the build says so if one is missing). Video
  tiles keep a video shape (`ratio`, default 16:9) in masonry, where photos
  keep theirs.
- **The lightbox** plays the video straight away. Next / previous / close
  removes the player, which stops it. While a video has focus, ← / → seek
  within it instead of changing items; Esc still closes.
- **With `lightbox: false`,** photos just sit in the grid, but videos still
  open (and step through only the videos).
- `captions: true` prints each video's `caption`, or its `title` if it has
  none. Each video also adds structured data, as in Media.

### Hero video

The hero's `center` and `overlay` variants take a muted, looping background
video. The hero's `image` is its poster: it shows first, the video fades in
over it once playing, and the variant's tint stays on top so the text reads
the same as on a photo.

```js
{ module: 'hero', props: {
    variant: 'overlay',
    title: 'Elle Sera',
    image: 'stage.jpg',   // poster — always set one
    video: 'stage-loop.mp4',
} }
```

Or with options:

```js
video: {
  sources: [{ src: 'stage-loop.webm' }, { src: 'stage-loop.mp4' }], // first one the browser can play
  mobile: 'stage-loop-small.mp4', // a lighter file for phones, or false for the poster only
  focus: 'center 30%',            // what stays in frame when the edges are cropped
  controls: false,                // hide the pause button (see below)
}
```

It's built to cost as little as possible:

- **No video at all** (nothing downloaded) for visitors with reduced motion
  turned on, or with Data Saver on, and on phones when `mobile: false`.
- **Loads last**, after the page has finished loading, so it never delays the
  poster, fonts or text.
- **Plays only while on screen**; scrolled past, it pauses.
- **A pause button** in the corner, which accessibility guidelines require for
  motion longer than five seconds. `controls: false` hides it for loops meant
  purely as ambience. That's a trade-off: visitors with reduced motion still
  get only the poster, but nobody else can stop it, so the page no longer
  meets WCAG 2.2.2. Keep those loops slow and subtle (no flashing, no fast
  cuts), and leave the button on for sites with accessibility requirements.
- **Never in the static HTML.** The build's prerender skips it, so the download
  can't start before those checks run.

**The file.** Short (10–20s, looped), no audio, 720p is plenty under a tint,
and small: aim for under 3–5MB. With ffmpeg, from any longer clip (`-ss` is
where to start, `-t` how long):

```
ffmpeg -ss 00:01:10 -t 15 -i input.mp4 -an -vf "scale=1280:-2" -c:v libx264 -crf 28 -preset slow -movflags +faststart stage-loop.mp4
ffmpeg -ss 00:01:10 -t 15 -i input.mp4 -an -vf "scale=640:-2"  -c:v libx264 -crf 30 -preset slow -movflags +faststart stage-loop-small.mp4
```

`-an` drops the audio track. A WebM version is optional (often smaller):
`-c:v libvpx-vp9 -crf 38 -b:v 0` in place of the `libx264` options, saved as
`.webm`.

YouTube and Vimeo links don't work as backgrounds (their players can't be
styled or kept quiet reliably); download the clip you're allowed to use, trim
it as above, and host the file. The build fails on a YouTube/Vimeo link, a
missing file, or `video` on a variant other than `center` / `overlay`.

## Build & deploy

```
npm run build           # vite build + prerender → outputs to /public
npm run build:staging   # same, using .env.staging
```

Upload `/public` to the host, then set up routing:
- **Apache / Bluehost** — copy `deploy/.htaccess` into the web root.
- **Nginx / Forge** — use the `location` and `error_page` rules in `deploy/nginx.conf.txt`.

### Publishing with one command

```
npm run publish:setup         # once: where the site goes, SSH key, connection test
npm run publish -- --dry-run  # build, then show what would change on the server
npm run publish               # build, launch check, upload
```

`npm run publish` refuses to deploy uncommitted work, warns about unpushed
commits, builds, runs the launch check (asking before it uploads if anything
fails), then rsyncs `public/` to the server over SSH and checks the live URL.
Where it goes is in `publish.config.js` at the root: no passwords, just an
SSH host alias and a folder, so it's safe to commit. Add a `staging` target
for sites that have one. The upload deletes server files that aren't in the
build, except `.well-known/`, `.htaccess` and anything you list in `exclude`.

`deploy/PUBLISHING.md` has every step by hand (keys, Forge, `~/.ssh/config`,
fixing connection errors), and how to add this to a site made from an older
Lodestar. The toolbox's Publish tool runs the same script.

Both serve each prerendered page as a plain file and return the site's own
Not Found page (`public/404.html`) with a real 404 status for anything else.
If prerendering can't run on your build machine, each config has a
commented-out fallback that sends unknown paths to the app instead.

### Not Found page

Any URL that isn't a page shows `src/views/NotFoundView.vue`: a large 404 in
the theme's accent, a heading, a button home, and links to the nav's pages.
It's styled only with theme tokens, so it matches whichever theme is active.
The wording is `notFound` in `src/config/site.js`. The build saves it as
`public/404.html` with `noindex`, so search engines don't index broken links.

`.env.staging` sets `noindex`, `.env.production` sets `index` (via the
`%VITE_ROBOTS%` token in `index.html`).

Running `npm run build` in *this* repo (the template, not a generated
project) still runs `vite build` for a quick local check, but skips
robots.txt/sitemap/page prerendering entirely — pointless for placeholder
content that's never deployed. That's controlled by the `.lodestar-template`
marker file at the repo root: `setup.mjs` excludes it from every generated
project, so a real client site always gets the full build.

### SEO — indexable by default

`npm run build` runs `vite build` and then `scripts/prerender.mjs`, which:
- writes `public/robots.txt` from `VITE_ROBOTS` (plus a `Sitemap:` line when indexable),
- writes `public/sitemap.xml` from `site.pages`, using `VITE_SITE_URL` (set by `setup.mjs`,
  or edit `.env.production` directly),
- visits every route from `site.pages` in a headless browser and writes the fully-rendered
  HTML to `public/<slug>/index.html` (`public/index.html` for home), so crawlers get real
  content on first request instead of an empty `#app` shell.

The existing `.htaccess` / `try_files` rules already serve a matching folder's `index.html`
before falling back to the SPA shell, so nothing in `/deploy` needs to change. Real visitors
still get the normal Vue app — it mounts over the prerendered markup like always, it just no
longer starts from a blank page. Requires `puppeteer` (a devDependency); if it's ever missing,
`robots.txt`/`sitemap.xml` still get written and prerendering is skipped with a warning.

## Layout

```
setup.mjs                 the CLI (Node built-ins only, no install needed)
index.html                fonts + title injected by setup
src/
  site.config.js          stable re-export — the real content lives in config/
  config/
    site.js                 brand, theme, contact, social, SEO defaults
    nav.js                  nav style, links, mega-nav settings
    footer.js               footer content and layout
    home.js                 home page — homePage entry + homeSections
    pages/<slug>.js         one file per other page
    modules/<n>.js          optional — sitewide module defaults
    index.js                assembles all of the above into `site`
  themes/                  base.css + _tokens.css + 4 themes + registry.js + overrides.css
  modules/                 swappable home sections + registry.js + manifest.js
  modules/pro/, pro-themes/  (not in this repo — created by installing a premium package)
  components/              AppNav, AppFooter, ui/ContactForm
  views/                   HomeView, PageView, ContactView, ModuleView, CollectionView, CollectionItemView
  components/SectionRenderer.vue  renders a list of modules (home, module, and collection pages)
  composables/useAssets.js image resolver
deploy/                    .htaccess + nginx snippet + PUBLISHING.md
scripts/prerender.mjs     robots.txt + sitemap.xml + per-page prerender (runs after build)
scripts/launch-check.mjs  launch check report (runs after prerender; lib in scripts/launch-check/)
scripts/publish.mjs       npm run publish (lib in scripts/publish/); publish-setup.mjs = publish:setup
scripts/toolbox/          the dev-only toolbox at /__tools
```
