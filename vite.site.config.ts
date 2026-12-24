import { defineConfig } from 'vite'

// Runs the documentation site directly from the source instead of the built files
const file = (path: string) => new URL(path, import.meta.url).pathname
export default defineConfig({
  root: 'site',
  server: { fs: { allow: ['..'] } },
  plugins: [{
    name: 'site-source',
    enforce: 'pre',
    resolveId: (id) => /^\.\/lib\/(\w+)\.js$/.exec(id) ? file(id === './lib/editor.js' ? './site/editor.js' : `./src/${/(\w+)\.js$/.exec(id)![1]}.ts`) : undefined,
    transformIndexHtml: (html) => html.replace('href="lib/style.css"', `href="/@fs${file('./src/style.css')}"`),
  }],
})
