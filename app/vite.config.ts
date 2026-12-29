import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig, loadEnv} from 'vite';

// Matches the hard-coded GA4 snippet in index.html, including its comment.
const GA_SNIPPET =
  /<!-- Google tag \(gtag\.js\) -->[\s\S]*?gtag\('config', 'G-GQX9V9CEH4', \{ send_page_view: false \}\);\s*<\/script>/;

export default defineConfig(({mode}) => {
  // Only `--mode staging` reads .env.staging. A plain `vite build` (production)
  // never loads it, so production output cannot be affected by staging files.
  const stagingEnv = mode === 'staging' ? loadEnv(mode, process.cwd(), '') : {};
  const stagingGaId = stagingEnv.VITE_GA_MEASUREMENT_ID;

  return {
    plugins: [
      react(),
      tailwindcss(),
      // Staging must never report into the production GA4 property
      // (G-GQX9V9CEH4). With no VITE_GA_MEASUREMENT_ID set — i.e. every
      // production build — this plugin is a pass-through no-op.
      {
        name: 'docipdf-staging-analytics-guard',
        enforce: 'pre',
        // JS/TS side of the same guard: the admin GA panel hard-codes the
        // production measurement id as a display fallback, which would
        // otherwise ship inside the staging bundle. Production builds never
        // enter this hook.
        transform(code: string, id: string) {
          if (mode !== 'staging' || !stagingGaId) {
            return null;
          }
          if (id.includes('node_modules') || !/\.(ts|tsx|js|jsx|mjs)$/.test(id)) {
            return null;
          }
          if (!code.includes('G-GQX9V9CEH4')) {
            return null;
          }
          return code.replace(/G-GQX9V9CEH4/g, stagingGaId);
        },
        transformIndexHtml(html: string) {
          if (mode !== 'staging' || !stagingGaId) {
            return html;
          }
          if (stagingGaId === 'off') {
            return html.replace(
              GA_SNIPPET,
              '<!-- GA tag removed for this staging build -->'
            );
          }
          return html.replace(/G-GQX9V9CEH4/g, stagingGaId);
        },
      },
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
