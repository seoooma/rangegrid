import { defineConfig } from 'vite'

export default defineConfig({
  build: {
    lib: { entry: { index: 'src/index.ts', react: 'src/react.ts', vue: 'src/vue.ts', xlsx: 'src/xlsx.ts', locales: 'src/locales.ts' }, formats: ['es'] },
    rollupOptions: { external: ['react', 'vue'], output: { chunkFileNames: '[name].js' } },
    minify: false,
  },
})
