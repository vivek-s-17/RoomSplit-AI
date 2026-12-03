import { defineConfig } from 'vitest/config';

// Also runs the pure Edge Function helpers, which live outside the app folder.
export default defineConfig({
  test: { include: ['src/**/*.test.ts', '../../packages/**/*.test.ts', '../../supabase/functions/**/*.test.ts'] },
  server: { fs: { allow: ['../..'] } },
});
