import { defineConfig } from 'vite'

// 開発時は、デモが読む配布ファイルの代わりにソースを直接読ませる
export default defineConfig({
  root: 'demo',
  server: { fs: { allow: ['..'] } },
  plugins: [{
    name: 'demo-source',
    enforce: 'pre',
    resolveId: (id) => (id === './masume.js' ? new URL('./src/index.ts', import.meta.url).pathname : undefined),
    transformIndexHtml: (html) => html.replace('href="masume.css"', 'href="/@fs' + new URL('./src/style.css', import.meta.url).pathname + '"'),
  }],
})
