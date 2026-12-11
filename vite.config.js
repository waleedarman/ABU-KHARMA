import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@ak-account': path.resolve(__dirname, 'src/assets/account'),
      '@ak-login': path.resolve(__dirname, 'src/assets/auth'),
      '@ak-game': path.resolve(__dirname, 'src/assets/welcome-game'),
      '@ak-shop': path.resolve(__dirname, 'src/assets/shop-catalog'),
      '@ak-shop-products': path.resolve(__dirname, 'src/assets/shop-products'),
      '@ak-home': path.resolve(__dirname, 'src/assets/home'),
      '@ak-welcome': path.resolve(__dirname, 'src/assets/welcome-promo'),
      '@ak-ai': path.resolve(__dirname, 'src/assets/ai-chat'),
      '@ak-loyalty': path.resolve(__dirname, 'src/assets/loyalty'),
      '@ak-site': path.resolve(__dirname, 'src/assets'),
    },
  },
  server: {
    open: '/treueprogramm',
  },
})
