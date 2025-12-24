
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
// Fix: Import process to ensure correct types for process.cwd() in TypeScript
import process from 'node:process';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  return {
    base: './', // 关键：确保打包后的资源引用途径是相对路径
    plugins: [react()],
    build: {
      outDir: 'dist',
      assetsDir: 'assets'
    }
  };
});
