import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig({
  server: {
    port: 5175,
    strictPort: true,
  },
  devtools: {
    // Remove this `apply` property to enable devtools for build as well
    apply: 'serve',
  },
  plugins: [react(), tailwindcss()],
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              // Shared by every page: React, the router and small helpers.
              name: 'vendor-react',
              test: /node_modules[\\/](react|react-dom|react-router|react-router-dom|scheduler|cookie|set-cookie-parser|clsx|tailwind-merge)[\\/]/,
              priority: 20,
            },
            {
              // Charts are heavy and only used on a few pages, so they load
              // only when one of those pages is opened.
              name: 'vendor-charts',
              test: /node_modules[\\/](recharts|d3-[^\\/]+|victory-vendor|decimal\.js-light|es-toolkit|immer|reselect|@reduxjs|react-redux|redux|redux-thunk|eventemitter3|use-sync-external-store|react-is|tiny-invariant)[\\/]/,
              priority: 10,
            },
          ],
        },
      },
    },
  },
})
