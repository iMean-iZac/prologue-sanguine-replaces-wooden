#!/usr/bin/env node
// Downloads the PBZModLoader SDK's game type package into vendor/game-api/.
//
// The package (TypeScript declarations generated from the game) is marked "UNLICENSED", so this
// repository does not store a copy. It is only needed to build and type check; the mod zip never
// contains it. The source is pinned to one commit of the public PBZModLoader repository, so every
// build uses the same types. To update: change COMMIT, run this script, then npm ci, check, test.
//
// Usage: node scripts/fetch-game-api.cjs [--force]
// Needs Git on the PATH. Run from the repository root.
'use strict';

const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const REPO = 'https://github.com/zoneoflkf/PBZModLoader.git';
const COMMIT = '97b9531c26dd37d6c31af8630ec98a4fd5210016';
const SOURCE_DIR = 'templates/ts-mod/vendor/game-api';
const EXPECTED_VERSION = '0.3.3';
const TARGET = path.resolve(__dirname, '..', 'vendor', 'game-api');

function git(args, cwd) {
    execFileSync('git', args, { cwd, stdio: ['ignore', 'ignore', 'inherit'] });
}

function installedVersion() {
    try {
        return JSON.parse(fs.readFileSync(path.join(TARGET, 'package.json'), 'utf8')).version;
    } catch {
        return undefined;
    }
}

function main() {
    const force = process.argv.includes('--force');
    if (!force && installedVersion() === EXPECTED_VERSION) {
        console.log(`vendor/game-api ${EXPECTED_VERSION} is already there (use --force to download again)`);
        return;
    }
    const work = fs.mkdtempSync(path.join(os.tmpdir(), 'pbz-game-api-'));
    try {
        git(['init', '-q'], work);
        git(['remote', 'add', 'origin', REPO], work);
        git(['sparse-checkout', 'set', '--no-cone', SOURCE_DIR], work);
        git(['fetch', '-q', '--depth', '1', '--filter=blob:none', 'origin', COMMIT], work);
        git(['checkout', '-q', 'FETCH_HEAD'], work);
        const source = path.join(work, ...SOURCE_DIR.split('/'));
        const version = JSON.parse(fs.readFileSync(path.join(source, 'package.json'), 'utf8')).version;
        if (version !== EXPECTED_VERSION) {
            throw new Error(`expected game-api ${EXPECTED_VERSION} at ${COMMIT}, found ${version}`);
        }
        fs.rmSync(TARGET, { recursive: true, force: true });
        fs.mkdirSync(path.dirname(TARGET), { recursive: true });
        fs.cpSync(source, TARGET, { recursive: true });
        console.log(`vendor/game-api ${version} downloaded from PBZModLoader ${COMMIT.slice(0, 7)}`);
    } finally {
        fs.rmSync(work, { recursive: true, force: true });
    }
}

try {
    main();
} catch (error) {
    console.error(`fetch-game-api: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
}
