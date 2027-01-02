// ============================================================
// collections/core.js — the categories of a 'collection' page. Plain JS, so the
// router, the modules, the build and the toolbox all agree on which pages exist.
//
//   categories: true                  a page for every value of `category`
//   categories: [                     or a list, which sets the order and details.
//     'Shirts',
//     { name: 'Knitwear', slug: 'knits', description: '…', image: 'knits.jpg', seo: { … } },
//   ]
//   categoryField: 'department'       when the items use another field's name
//
// An item's field can be a list, to be in several. A value that isn't in the
// list still gets a page, after the ones that are, so nothing goes missing.
// ============================================================

export const slugify = (s) => String(s ?? '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f'’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')

const valuesOf = (item, field) => [item?.[field] ?? []].flat().map((v) => String(v).trim()).filter(Boolean)

// -> [{ name, slug, path, description, image, seo, items }], or [] when they're off
export function categoriesOf(page) {
  if (page?.view !== 'collection' || !page.categories) return []
  const field = page.categoryField || 'category'
  const items = page.items || []
  const listed = (Array.isArray(page.categories) ? page.categories : []).map((c) => (typeof c === 'string' ? { name: c } : c)).filter((c) => c?.name)
  const names = new Set(listed.map((c) => c.name))
  const rest = [...new Set(items.flatMap((i) => valuesOf(i, field)))].filter((n) => !names.has(n)).map((name) => ({ name }))
  return [...listed, ...rest].map((c) => {
    const slug = c.slug || slugify(c.name)
    return { ...c, slug, path: `/${page.slug}/${slug}`, items: items.filter((i) => valuesOf(i, field).includes(c.name)) }
  }).filter((c) => c.slug)
}

// What's wrong with them, as lines for the build. Empty when all is well.
export function categoryProblems(page) {
  const out = [], seen = new Map()
  const slugs = new Set((page.items || []).map((i) => i.slug))
  for (const c of categoriesOf(page)) {
    if (!/^[a-z0-9][a-z0-9-]*$/.test(c.slug)) out.push(`collection "${page.slug}": category "${c.name}" has the slug "${c.slug}", which should be lowercase letters, numbers and dashes`)
    if (seen.has(c.slug)) out.push(`collection "${page.slug}": categories "${seen.get(c.slug)}" and "${c.name}" both use ${c.path}. Give one a slug of its own`)
    if (slugs.has(c.slug)) out.push(`collection "${page.slug}": ${c.path} is both a category and an item. Give the category a different slug`)
    seen.set(c.slug, c.name)
  }
  return out
}

// What applySeo needs for a category's page
export const categorySeo = (page, c) => ({
  slug: c.path.slice(1), name: c.name,
  seo: c.seo || { description: c.description || `${c.name}: ${c.items.slice(0, 4).map((i) => i.name).join(', ')}${c.items.length > 4 ? ' and more' : ''}.` },
})
