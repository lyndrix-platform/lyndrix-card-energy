import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { resolve } from 'path'

// Global name of the bundle: what the host computes from the plugin id (`bundleGlobalName` in its registry.ts):
// every character except letters and digits becomes `_`.
const GLOBAL = '__lyndrix_plugin_lyndrix_card_energy'

export default defineConfig({
  plugins: [react({ jsxRuntime: 'classic' })],
  build: {
    // Both target tablets of the host run a current Chrome WebView.
    target: 'es2020',
    lib: {
      entry: resolve(__dirname, 'app/ui/react/index.tsx'),
      name: GLOBAL,
      formats: ['iife'],
      fileName: () => 'ui_bundle.js',
    },
    outDir: 'app/ui/static',
    emptyOutDir: false,
    minify: true,
    rollupOptions: {
      // Shared from the host shell via window globals - never bundled.
      external: ['react', 'react-dom', 'react-dom/client', 'react-i18next', 'i18next'],
      output: {
        globals: {
          react: '__lyndrix_react',
          'react-dom': '__lyndrix_react',
          'react-dom/client': '__lyndrix_react_dom_client',
          'react-i18next': '__lyndrix_react_i18next',
          i18next: '__lyndrix_i18n',
        },
      },
    },
  },
})
