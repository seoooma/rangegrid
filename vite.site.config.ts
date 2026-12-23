import { defineConfig } from 'vite'

// 説明サイトを、配布ファイルの代わりにソースを直接読ませて動かす
const file = (path: string) => new URL(path, import.meta.url).pathname
export default defineConfig({
  root: 'site',
  server: { fs: { allow: ['..'] } },
  plugins: [{
    name: 'site-source',
    enforce: 'pre',
    resolveId: (id) => /^\.\/lib\/(\w+)\.js$/.exec(id) ? file(`./src/${/(\w+)\.js$/.exec(id)![1]}.ts`) : undefined,
    transformIndexHtml: (html) => html.replace('href="lib/style.css"', `href="/@fs${file('./src/style.css')}"`),
  }],
})
