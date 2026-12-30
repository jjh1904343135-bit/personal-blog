import { build } from 'vite'
import { cpSync, mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../private/remote-write/', import.meta.url))
const outDir = fileURLToPath(new URL('../docs/public/write/', import.meta.url))
await build({ configFile: false, root, base: '/write/', build: { outDir, emptyOutDir: true }, define: { 'process.env.NODE_ENV': JSON.stringify('production') } })

// 线上文章页由 Function 返回 HTML，公式样式与字体需要作为静态文件提供。
const katex = fileURLToPath(new URL('../node_modules/katex/dist/', import.meta.url))
const vendor = fileURLToPath(new URL('../docs/public/vendor/katex/', import.meta.url))
mkdirSync(vendor, { recursive: true })
cpSync(`${katex}katex.min.css`, `${vendor}katex.min.css`)
cpSync(`${katex}fonts`, `${vendor}fonts`, { recursive: true, filter: (file) => !/\.(?:ttf|woff)$/.test(file) })
