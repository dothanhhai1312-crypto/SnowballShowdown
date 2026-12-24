import { defineConfig } from 'vite';

/**
 * Strip the dev-only CDN importmap on production builds because Vite already
 * bundles Three.js directly inside dist/assets/*.js (100% offline for itch.io).
 */
function stripImportmapOnBuild() {
  return {
    name: 'strip-importmap-on-build',
    apply: 'build',
    transformIndexHtml(html) {
      return html.replace(/\s*<script\s+type=["']importmap["']>[\s\S]*?<\/script>\s*/i, '\n');
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [stripImportmapOnBuild()],
  server: {
    port: 5173,
    open: false,
  },
  build: {
    target: 'es2022',
    outDir: 'dist',
  },
});
