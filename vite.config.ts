import { defineConfig } from 'vite'

export default defineConfig({
  build: {
    lib: { entry: { masume: 'src/index.ts', react: 'src/react.ts' }, formats: ['es'] },
    rollupOptions: { external: ['react'], output: { chunkFileNames: '[name].js' } },
    minify: false,
  },
})
