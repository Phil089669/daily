import {
  defineConfig,
  minimal2023Preset,
} from '@vite-pwa/assets-generator/config'

// All PNG icons are generated from public/icon.svg during the build.
export default defineConfig({
  headLinkOptions: { preset: '2023' },
  preset: {
    ...minimal2023Preset,
    apple: {
      ...minimal2023Preset.apple,
      padding: 0,
      resizeOptions: { background: '#119f63' },
    },
    maskable: {
      ...minimal2023Preset.maskable,
      resizeOptions: { background: '#119f63' },
    },
  },
  images: ['public/icon.svg'],
})
