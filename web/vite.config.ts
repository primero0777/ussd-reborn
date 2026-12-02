import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { ussdDevPlugin } from './vite-plugin-ussd-dev';

export default defineConfig({
  plugins: [react(), ussdDevPlugin()],
  test: {
    globals: true,
    environment: 'jsdom',
    include: ['tests/**/*.test.{ts,tsx}'],
    passWithNoTests: true,
  },
});
