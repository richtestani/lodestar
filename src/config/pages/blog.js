// ============================================================
// config/pages/blog.js — a blog: a listing at /<slug> plus one page
// per post at /<slug>/<post-file-name>.
//
// Posts are Markdown files in src/content/<folder>/. `folder` defaults
// to the slug, so renaming the section is one change:
//   slug: 'notes'                     → /notes, posts in src/content/notes/
//   slug: 'notes', folder: 'blog'     → /notes, posts stay in src/content/blog/
//
// Each post starts with frontmatter:
//   ---
//   title: How I rebuilt a WordPress site in Vue
//   date: 2026-12-14            (or 2026-12-14 09:00, local time)
//   description: One or two sentences for the listing, search and link previews.
//   image: cover.jpg            (optional — from src/assets/images/)
//   imageAlt: What the image shows
//   draft: true                 (optional — keeps it unpublished)
//   ---
//
// Drafts, and posts whose date is still in the future, show in
// `npm run dev` (with a badge) but are left out of the build entirely.
// A scheduled post goes live with the first build after its date, so
// rebuild on a schedule (e.g. a daily Forge job) if you post ahead.
// ============================================================
export const page = {
  slug: 'blog',
  name: 'Blog',            // nav label; set showInNav: false to leave it out
  view: 'blog',
  // folder: 'blog',       // src/content/<folder>/ — defaults to slug

  eyebrow: 'Journal',
  title: 'Notes from the ==workshop==',
  intro: 'How things get made, and what we learn along the way.',
  perPage: 10,             // posts per listing page; 0 = all on one page
  // readingTime: false,   // hide "5 min read"
  // backLabel: 'All posts', // the link at the end of each post
  // empty: 'No posts yet. Check back soon.',

  seo: {
    description: 'Notes from the Dovetail workshop: process, materials and new work.',
  },
}
