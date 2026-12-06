// Packs the preview build (dist-demo, from `vite build --mode demo`) into one HTML fragment
// with the CSS and JS inlined. The preview shows a made-up plan (src/data/planExample.ts).
//
//   node scripts/bundle-demo.mjs [out.html]
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const [out = 'dist-demo/ukazka.html'] = process.argv.slice(2)
const dist = 'dist-demo'
const html = readFileSync(join(dist, 'index.html'), 'utf8')
const js = /<script type="module" crossorigin src="\.?\/?([^"]+)"><\/script>/.exec(html)?.[1]
const css = /<link rel="stylesheet" crossorigin href="\.?\/?([^"]+)">/.exec(html)?.[1]
if (!js || !css) throw new Error('dist-demo/index.html: script or stylesheet tag not found')

// Keep "</script" sequences from closing the inline tags early.
const safe = (s) => s.replace(/<\/(script)/gi, '<\\/$1')

// Web fonts come from Google Fonts, the one stylesheet host allowed in embedded views.
const fonts = html.match(/<link rel="(?:preconnect|stylesheet)" href="https:\/\/fonts\.(?:googleapis|gstatic)\.com[^>]*>/g) ?? []

const parts = [
  '<title>Publikační plán</title>',
  ...fonts,
  `<style>${readFileSync(join(dist, css), 'utf8')}</style>`,
  '<div id="root"></div>',
]
parts.push(`<script type="module">${safe(readFileSync(join(dist, js), 'utf8'))}</script>`)

writeFileSync(out, parts.join('\n'))
console.log(`${out}: ${(Buffer.byteLength(parts.join('\n')) / 1024).toFixed(0)} kB`)
