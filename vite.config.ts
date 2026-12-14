import { fileURLToPath, URL } from 'node:url'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  build: {
    rolldownOptions: {
      // Cache instrument models and shared dialog primitives separately from the app.
      output: {
        codeSplitting: {
          groups: [
            { name: 'instruments', test: /\/src\/audio\/voices\.ts$/ },
            { name: 'dialogs', test: /\/@radix-ui\/react-dialog\// },
          ],
        },
      },
    },
  },
})
