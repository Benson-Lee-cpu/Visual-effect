import { defineConfig } from 'vite';
import glsl from 'vite-plugin-glsl';

export default defineConfig({
  base: '/Visual-effect/',
  plugins: [glsl()],
  server: {
    host: true,
    allowedHosts: ['.trycloudflare.com']
  },
  assetsInclude: ['**/*.stl', '**/*.glb', '**/*.gltf'],
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    sourcemap: false
  }
});
