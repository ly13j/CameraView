import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import process from 'node:process';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  return {
    base: './', // 确保打包后的资源引用路径是相对路径
    plugins: [react()],
    define: {
      __GEMINI_API_KEY__: JSON.stringify(env.GEMINI_API_KEY || env.VITE_GEMINI_API_KEY || '')
    },
    build: {
      outDir: 'dist',
      assetsDir: 'assets'
    }
  };
});
