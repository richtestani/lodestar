import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import svgLoader from 'vite-svg-loader'
import { imagetools } from 'vite-imagetools'
import lodestarTheme from './scripts/vite-plugin-theme.mjs'
import lodestarToolbox from './scripts/toolbox/index.mjs'
import lodestarBlog from './scripts/vite-plugin-blog.mjs'
import { fileURLToPath, URL } from 'node:url'

import Markdown from 'unplugin-vue-markdown/vite'
import anchor from 'markdown-it-anchor'

// outDir 'public' matches the Forge/Bluehost deploy convention.
// Change to 'dist' if you prefer the Vite default.
export default defineConfig({
  plugins: [
	  vue({ include: [/\.vue$/, /\.md$/] }), 
      Markdown({
        // wraps compiled markdown output in a class for typography styling
        wrapperClasses: 'prose',
        markdownItSetup(md) {
          md.use(anchor, {
            // controls exactly how "Browser Support" -> "browser-support"
            slugify: (s) =>
              s.toLowerCase().trim().replace(/[^\w\s-]/g, '').replace(/\s+/g, '-'),
            level: [2, 3], // only h2/h3 get anchors — matches ScrollSpyNav's query
          })
        },
      }),
	  svgLoader(),
	  imagetools(), // build-time resizing for srcset() in composables/useAssets.js
	  lodestarTheme(), // theme + fonts come from `theme` in src/config/site.js
	  lodestarToolbox(), // dev only: toolbox at /__tools (theme editor, …); off: `tools = false` in src/config/site.js
	  lodestarBlog(), // posts for 'blog' pages, from src/content/<folder>/*.md
  ],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  build: { outDir: 'public', emptyOutDir: true },
})
