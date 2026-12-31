// ============================================================
// config/pages/timeline.js — every layout of the timeline module on one
// page, all from the same items. A 'rows' page: pick the one you like,
// copy its entry into config/home.js or another page, and delete this
// page (its file, plus its import and entry in config/index.js).
//
//   variant    basic | journey
//   direction  vertical | horizontal
//   width      contained | full-bleed
//
// README → Timeline explains items, dates and the other settings.
// ============================================================

const items = [
  { date: '2014', title: 'A borrowed bench', text: 'Evenings and weekends in the corner of a boatbuilder’s shed, making cutting boards for friends.', image: 'ph-photo-01.webp', alt: 'A workbench with hand tools' },
  { date: '2016', title: 'The first market stall', text: 'Forty boards, twelve bowls and a folding table. We sold out by noon and went home with a list of orders.', image: 'ph-wide-02.webp', alt: 'The market stall' },
  { date: 'Spring 2019', title: 'A workshop of our own', text: 'An old net loft by the water, with enough room for a kiln and a second pair of hands.', image: 'ph-photo-03.webp', alt: 'Inside the workshop' },
  { date: '2020', title: 'Orders by post', text: 'The shop closed its doors for a while, so we learned to pack a bowl well enough to survive anything.', image: 'ph-wide-03.webp', alt: 'Parcels ready to send' },
  { date: 'Today', title: 'Forty makers, same bench', text: 'We work with potters, weavers and woodworkers up and down the coast. The first bench is still in use.', image: 'ph-photo-04.webp', alt: 'The workshop today', cta: { label: 'Come and visit', to: '/contact' } },
]

const show = (id, variant, direction, width, title, intro) => ({
  id, flush: true,
  modules: [{ module: 'timeline', props: { variant, direction, width, eyebrow: `${variant} · ${direction} · ${width}`, title, intro, items } }],
})

export const page = {
  slug: 'timeline', name: 'Timeline', view: 'rows',
  seo: { title: 'Timeline — Dovetail & Co.', description: 'How a borrowed bench became a workshop of forty makers.' },
  rows: [
    show('basic-vertical',        'basic',   'vertical',   'contained',  'From a borrowed bench', 'The line fills in as you scroll.'),
    show('basic-horizontal',      'basic',   'horizontal', 'contained',  'Year by year', 'Swipe, drag, use the arrows or click a card.'),
    show('journey-vertical',      'journey', 'vertical',   'contained',  'Scroll through the years', 'The year rolls with you. Click a date to jump to it.'),
    show('journey-horizontal',    'journey', 'horizontal', 'contained',  'Turn the dial', 'Drag the ruler, tap a date or use the arrow keys.'),
    show('basic-vertical-full',   'basic',   'vertical',   'full-bleed', 'Edge to edge', 'Pictures on one side, the story on the other.'),
    show('basic-horizontal-full', 'basic',   'horizontal', 'full-bleed', 'Off the edge', 'Starts level with the page and runs off the screen.'),
    show('journey-vertical-full', 'journey', 'vertical',   'full-bleed', 'The whole screen', 'Each picture fills the window and fades into the next.'),
    show('journey-horizontal-full', 'journey', 'horizontal', 'full-bleed', 'The wide dial', 'The same dial, with the picture filling the band.'),
  ],
}
