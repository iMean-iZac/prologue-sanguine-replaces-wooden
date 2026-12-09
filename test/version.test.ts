import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MOD_VERSION } from '../src/mod';

function readJson(path: string): { version: string; packages?: Record<string, { version?: string }> } {
    return JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
}

describe('version', () => {
    // The release workflow checks the tag against package.json; the log and Mods Menu show MOD_VERSION.
    it('MOD_VERSION matches package.json and package-lock.json', () => {
        const pkg = readJson('../package.json');
        const lock = readJson('../package-lock.json');
        expect(MOD_VERSION).toBe(pkg.version);
        expect(lock.version).toBe(pkg.version);
        expect(lock.packages?.['']?.version).toBe(pkg.version);
    });

    it('is a plain release version (no pre-release suffix)', () => {
        expect(MOD_VERSION).toMatch(/^\d+\.\d+\.\d+$/);
    });
});
