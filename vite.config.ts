import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { devMatchingPlugin } from './dev/devMatchingPlugin';

export default defineConfig(({ command }) => ({
  plugins: [react(), ...(command === 'serve' ? [devMatchingPlugin()] : [])],
}));
