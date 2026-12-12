import { defineConfig } from 'vite'
export default defineConfig({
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
})
