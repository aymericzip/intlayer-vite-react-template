import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { visualizer } from 'rollup-plugin-visualizer';
import { defineConfig } from 'vite';
import { intlayer, intlayerCompiler } from 'vite-intlayer';

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [
    react(),
    intlayer(),
    intlayerCompiler(),
    tailwindcss(),
    visualizer({
      emitFile: true,
      filename: 'stats.html',
    }),
  ],
  preview: {
    // `vite preview` refuses unknown host names: any domain may serve the app
    allowedHosts: true,
  },
});
