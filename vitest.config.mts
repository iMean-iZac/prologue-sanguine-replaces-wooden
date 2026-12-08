import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// The game's 'ue' and 'puerts' modules only exist inside the game, so tests swap them
// for the fakes in test/stubs/.
export default defineConfig({
    resolve: {
        alias: {
            ue: fileURLToPath(new URL('./test/stubs/ue.ts', import.meta.url)),
            puerts: fileURLToPath(new URL('./test/stubs/puerts.ts', import.meta.url)),
        },
    },
    test: {
        include: ['test/**/*.test.ts'],
        restoreMocks: true,
        coverage: {
            provider: 'v8',
            include: ['src/**/*.ts'],
            reporter: ['text', 'html'],
            thresholds: { lines: 90, functions: 90, branches: 85, statements: 90 },
        },
    },
});
