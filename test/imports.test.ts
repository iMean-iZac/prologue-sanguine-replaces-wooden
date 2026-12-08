import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// Regression guard for Stage 1 test round 2: `import * as UE from 'ue'` compiles to
// `__importStar(require('ue'))`, which loses PuerTS's lazily resolved classes in game.
// Value imports from the game modules must be named imports; `import type * as` is fine.
const SRC = join(__dirname, '..', 'src');

describe('game module imports', () => {
    const files: string[] = readdirSync(SRC).filter((f: string) => f.endsWith('.ts'));

    it('finds the source files', () => {
        expect(files).toContain('ueGame.ts');
    });

    it.each(files)('%s has no namespace value import from ue or puerts', (file) => {
        const source = readFileSync(join(SRC, file), 'utf8');
        const bad = source.match(/^\s*import\s+\*\s+as\s+\w+\s+from\s+['"](ue|puerts)['"]/gm);
        expect(bad).toBeNull();
    });
});
