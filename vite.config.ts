import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Göreli yollar: oyun GitHub Pages gibi bir alt klasörde de çalışsın.
  base: './',
  build: {
    // Three.js tek başına ~500 KB (gzip ~130 KB); bu beklenen bir boyut.
    chunkSizeWarningLimit: 800,
  },
  server: {
    port: 5173,
    host: true, // Aynı ağdaki telefondan test edebilmek için.
  },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
});
