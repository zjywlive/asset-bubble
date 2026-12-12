import assert from 'node:assert/strict'
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { build } from 'vite'

const svgs = {}
const marks = (await readdir('public/marks')).filter((name) => name.endsWith('.svg')).sort()
for (const path of ['asset.svg', ...marks.map((name) => 'marks/' + name)]) {
  svgs[path] = 'data:image/svg+xml;base64,' + (await readFile('public/' + path)).toString('base64')
}

// Bundle in memory so the web demo in dist-demo/ stays untouched.
const { output } = await build({
  mode: 'demo',
  configFile: false,
  publicDir: false,
  define: { __PORTABLE_SVGS__: JSON.stringify(svgs) },
  build: {
    write: false,
    cssCodeSplit: false,
    assetsInlineLimit: Number.MAX_SAFE_INTEGER,
    rolldownOptions: {
      input: 'src/main.tsx',
      output: { codeSplitting: false },
      onwarn(warning, emit) {
        if (warning.code === 'MODULE_LEVEL_DIRECTIVE' && warning.message.includes('use client')) return
        emit(warning)
      },
    },
  },
})
const js = output.find((entry) => entry.type === 'chunk' && entry.isEntry)
const css = output.find((entry) => entry.type === 'asset' && entry.fileName.endsWith('.css'))
assert(js && css && output.length === 2, 'Expected one script, one stylesheet and no external assets')
assert(!js.imports.length && !js.dynamicImports.length, 'Unexpected dependency in standalone build')
const notices = await Promise.all(
  ['THIRD-PARTY.txt', 'figtree.LICENSE.txt'].map((name) => readFile('public/' + name, 'utf8')),
)
const html = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; connect-src 'none'; img-src data: blob:; font-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#080b10">
<title>Asset Bubble · 离线演示</title>
<link rel="icon" href="${svgs['asset.svg']}">
<style>${css.source}
a[href^="http"] { display:none !important }
</style>
</head>
<body style="background:#080b10;margin:0">
<div id="root"></div>
<script type="module">${js.code.replace(/<\/script/gi, '<\\/script')}</script>
<script type="text/plain" id="third-party-notices">${notices.join('\n\n').replace(/<\/script/gi, '<\\/script')}</script>
</body>
</html>
`
await mkdir('dist-demo', { recursive: true })
const file = 'dist-demo/asset-bubble-demo.html'
await writeFile(file, html)
console.log(file, Buffer.byteLength(html), 'bytes')
