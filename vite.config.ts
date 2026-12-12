import { defineConfig } from 'vite'
export default defineConfig(({ mode }) => ({
  plugins:
    mode === 'demo'
      ? [
          {
            name: 'static-demo',
            transformIndexHtml(html: string) {
              return html
                .replace('lang="zh-CN"', 'lang="en"')
                .replace(
                  '<head>',
                  `<head>
    <meta http-equiv="Content-Security-Policy" content="default-src 'self'; connect-src 'none'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; form-action 'none'" />`,
                )
                .replace(/<title>.*?<\/title>/, '<title>Asset Bubble · Interactive market demo</title>')
                .replace(
                  /<meta name="description"[^>]*>/,
                  '<meta name="description" content="Explore eight markets with interactive bubbles, heatmaps and charts. This demo uses simulated prices." />',
                )
            },
          },
        ]
      : [],
  build: {
    rolldownOptions: {
      onwarn(warn, emit) {
        // This bundle runs wholly in the browser. RSC boundaries aren't needed.
        if (warn.code === 'MODULE_LEVEL_DIRECTIVE' && warn.message.includes('use client')) return
        emit(warn)
      },
      output: {
        codeSplitting: {
          groups: [
            { name: 'react', test: /node_modules\/(react|react-dom|scheduler)\// },
            { name: 'locale', priority: 3, test: /@astryxdesign\/core\/dist\/i18n\/generated-locales/ },
            { name: 'theme', priority: 2, test: /@astryxdesign\/core\/dist\/theme\/|theme-neutral/ },
            {
              name: 'slider',
              priority: 4,
              test: /@astryxdesign\/core\/dist\/Slider\//,
            },
            {
              name: 'controls',
              priority: 2,
              test: /@astryxdesign\/core\/dist\/(Switch|TextInput|Field|SegmentedControl)\//,
            },
            { name: 'astryx', test: /node_modules\/@astryxdesign\// },
            { name: 'icons', test: /node_modules\/lucide-react\// },
          ],
        },
      },
    },
  },
}))
