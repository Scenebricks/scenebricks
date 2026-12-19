import {defineConfig} from 'vite'
import react from '@vitejs/plugin-react'
import {resolve} from 'node:path'
const root = resolve('apps/website')
const cors = { origin: [/^null$/, /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/] }
export default defineConfig({
  root, base: './', plugins:[react()],
  server:{cors, strictPort:true}, preview:{cors,strictPort:true},
  build:{ target:'es2022', outDir:resolve('dist'),emptyOutDir:true,
    rolldownOptions:{input:{index:resolve(root,'index.html'),demo:resolve(root,'demo.html')}}}
})
