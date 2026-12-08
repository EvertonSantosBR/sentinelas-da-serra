import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// BASE_PATH: subcaminho do GitHub Pages (usuario.github.io/sentinelas-da-serra/).
// Em desenvolvimento, /api vai para o backend local pelo proxy
// (API_ALVO=https://... aponta para outra API, ex.: a de producao).
export default defineConfig({
  base: process.env.BASE_PATH || '/',
  plugins: [react()],
  server: {
    port: 5173,
    proxy: { '/api': { target: process.env.API_ALVO || 'http://localhost:3000', changeOrigin: true } },
  },
});
