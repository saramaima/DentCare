import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({mode}) => ({
  plugins: [react()],
  define: { __DENTCARE_MOCK__: JSON.stringify(loadEnv(mode,process.cwd(),'VITE_').VITE_USE_MOCK === 'true') },
  build: { rollupOptions: { output: { manualChunks(id) {
    if (id.includes('/node_modules/react/') || id.includes('/node_modules/react-dom/') || id.includes('/node_modules/scheduler/')) return 'react';
    if (id.includes('/node_modules/@mui/') || id.includes('/node_modules/@emotion/') || id.includes('/node_modules/stylis/')) return 'material';
  } } } },
}));
