import { defineConfig } from 'vite';

export default defineConfig({
  server: { port: 5180, fs: { allow: ['..'] } },
  preview: { port: 4180 },
  build: {
    target: 'es2021',
    // The 3D chunk is loaded on demand, after first paint.
    chunkSizeWarningLimit: 600,
    rollupOptions: { input: { main: 'index.html', notFound: '404.html' } },
  },
});
