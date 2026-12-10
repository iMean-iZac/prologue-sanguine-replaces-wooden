#!/usr/bin/env node
// Downloads the in-game dev tools zip (watch-log.ps1, the live colour viewer for loader.log) from a
// pinned release of the pbz-test-round-page-skill repository, and checks its SHA-256.
//
// The tools only go into the dev build (scripts/package-dev.sh), never into the release zip. The
// download needs no token: release assets of a public repository are public. To update: change
// TAG and SHA256 to the new release's (its SHA256SUMS asset), run this script, then package-dev.sh.
//
// Usage: node scripts/fetch-dev-tools.cjs <output-zip> [--sha256 <hex>]
// --sha256 overrides the pinned hash (used to check that a wrong hash is refused).
'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const REPO = 'iMean-iZac/pbz-test-round-page-skill';
const TAG = 'v1.2.0';
const SHA256 = '4aae13c2b7c778739ac71e55115cf440fb215b759debdd32bdfcc68d61a22117';
const ASSET = `pbz-dev-tools-${TAG}.zip`;
const URL = `https://github.com/${REPO}/releases/download/${TAG}/${ASSET}`;

async function main() {
    let out;
    let expected = SHA256;
    const args = process.argv.slice(2);
    for (let i = 0; i < args.length; i++) {
        if (args[i] === '--sha256') expected = args[++i];
        else out = args[i];
    }
    if (!out || !expected) throw new Error('usage: node scripts/fetch-dev-tools.cjs <output-zip> [--sha256 <hex>]');

    const response = await fetch(URL, { redirect: 'follow' });
    if (!response.ok) throw new Error(`download failed: HTTP ${response.status} for ${URL}`);
    const bytes = Buffer.from(await response.arrayBuffer());
    const actual = crypto.createHash('sha256').update(bytes).digest('hex');
    if (actual !== expected) {
        throw new Error(`${ASSET}: SHA-256 is ${actual}, expected ${expected}; refusing to use it`);
    }
    fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
    fs.writeFileSync(out, bytes);
    console.log(`${ASSET} (${REPO} ${TAG}, ${bytes.length} bytes) verified and saved to ${out}`);
}

main().catch(error => {
    console.error(`fetch-dev-tools: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
});
