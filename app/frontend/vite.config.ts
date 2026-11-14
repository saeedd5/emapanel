// /root/emapanel/app/frontend/vite.config.ts
import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

export default defineConfig({
  plugins: [vue()],
  server: {
    port: 4102,
    host: true,
    proxy: {
      '/api': {
        target: 'http://localhost:4101',
        changeOrigin: true,
      },
    },
  },
  preview: {
    port: 4102,
    host: true,
  },
});