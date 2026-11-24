import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// In dev, /api goes to the API gateway (the only backend entry point).
export default defineConfig({
  plugins: [react()],
  server: { port: 5173, proxy: { '/api': { target: process.env.GATEWAY_URL || 'http://localhost:18080', changeOrigin: true } } },
});
