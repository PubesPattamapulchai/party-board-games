import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    // Every import of lib/firebase inside src gets the in-memory database instead.
    alias: [
      {
        find: /^(\.{1,2}\/)+lib\/firebase$/u,
        replacement: fileURLToPath(new URL('./tests/support/fakeFirebase.ts', import.meta.url)),
      },
    ],
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.{ts,tsx}'],
  },
});
