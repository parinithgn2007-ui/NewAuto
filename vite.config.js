import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  // GitHub Pages serves this project from /NewAuto/; local Vite remains at /.
  base: process.env.GITHUB_ACTIONS ? '/NewAuto/' : '/',
  plugins: [react()],
});
