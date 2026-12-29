// ============================================================
// config/pages/docs.js — puts the documentation section in the menu.
//
// The docs themselves are the .md files in src/content/docs/, one page
// each at /docs/<file-name>. /docs opens the first one, by the `order:`
// in each file's frontmatter. `name` is the menu label; the position of
// this page in config/index.js is its place in the menu.
//
// showInNav: false keeps docs out of the menu. To remove docs entirely,
// delete the .md files, and this page's two lines in config/index.js.
// The slug has to stay 'docs'.
// ============================================================
export const page = {
  slug: 'docs',
  name: 'Docs',
  view: 'docs',
}
