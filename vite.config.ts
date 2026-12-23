import { defineConfig } from 'vite'

export default defineConfig({
  build: {
    lib: { entry: { index: 'src/index.ts', react: 'src/react.ts', xlsx: 'src/xlsx.ts' }, formats: ['es'] },
    rollupOptions: { external: ['react'], output: { chunkFileNames: '[name].js' } },
    minify: false,
  },
})
