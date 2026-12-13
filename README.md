# Prologue Sanguine Replaces Wooden Sanguine

A [PBZModLoader](https://openmods.nexus/mods/kintaromodding/phantombladezero_pbzmodloader) mod for **Phantom Blade Zero**.
The **Wooden Sanguine** fights and looks like the **Sanguine (HeiMoShang)** you wield in the Prologue's
final fight, while staying a starter weapon.

Download it from [Nexus Mods](https://www.nexusmods.com/phantombladezero/mods/1900), [openmods](https://openmods.nexus/mods/imean-izac/prologue-sanguine-replaces-wooden) or this repository's
[Releases](../../releases) page: all three serve the same zip.

![Cover: the Wooden Sanguine and the Prologue Sanguine](docs/cover.webp)

What it changes, in memory only (nothing is written to game files or saves):

- **Moves:** the Wooden Sanguine (`Weapon_Hun_WoodenSword`) uses the Prologue Sanguine's moveset
  (`Weapon_Hun_HeiMoShang_Prologue`): attacks, combos, switch attacks and draw.
- **Look:** the Prologue Sanguine's blade, scabbard and swing trail.
- **Balance:** it keeps its own damage multipliers (0.8, against 1.0 for the default Sanguine and
  1.62 for the Prologue one) and doesn't get the Infernal Red passive.
- **Settings (new in 1.1.0):** with [Mods Menu](https://www.nexusmods.com/phantombladezero/mods/149)
  you can turn the mod or the look off and scale the damage in game. See [Settings](#settings).
- **Unchanged:** its name and inventory picture, its sounds, and every other weapon, including the
  default Sanguine.

The moves and look apply when the game starts or a save loads. If you turn the mod or the look on or
off during play (in Mods Menu, or `mods.ini` + Alt+F5), reload your save without saving to see the
change. The damage scale applies on your next hit. Next ideas are in [docs/ROADMAP.md](docs/ROADMAP.md).

## Known issues

- **Tempered Sanguine:** once the default Sanguine is tempered into Infernal Rouge, the Wooden Sanguine
  becomes Infernal Rouge too: its Weapon Art gets Infernal Rouge's buff and recast attack. The game
  unlocks this from your tempering progress, not from the weapon, and the Prologue Sanguine's moveset
  is the same one Infernal Rouge uses.
- Turning the mod or the look on or off during play needs a save reload (without saving). The game sets
  up a weapon's moves when it goes into a slot, and the mod never moves weapons between slots.
- The Wooden Sanguine keeps its own sounds, name and inventory picture.

## Requirements

- **Players:**
  - Phantom Blade Zero.
  - [PBZModLoader](https://openmods.nexus/mods/kintaromodding/phantombladezero_pbzmodloader) v2.2.0 or newer (KintaroModding's build, GPL-3.0). It is based on
    [the original PBZModLoader by zoneoflkf](https://www.nexusmods.com/phantombladezero/mods/113).
  - Optional: [Mods Menu](https://www.nexusmods.com/phantombladezero/mods/149) 1.4.0 or newer
    (API 5), for the in-game settings. The mod registers through the API described in its
    Mod author section. Without Mods Menu the mod uses the defaults: Enabled On, Prologue look On,
    Damage scale x1.
- **Developers:** Node.js 22 or newer and npm, plus Git.

The mod is built with the [PBZModLoader SDK](https://github.com/zoneoflkf/PBZModLoader).

## Install (players)

1. Download `prologue-sanguine-replaces-wooden-v1.1.0.zip` from the [Releases](../../releases) page
   (or the mod's [Nexus Mods](https://www.nexusmods.com/phantombladezero/mods/1900) page).
2. Quit the game.
3. Install it:
   - **With [UEMM](https://www.nexusmods.com/phantombladezero/mods/2)** (tested with 2.6.0): add the
     zip as a mod. It's laid out for the game root.
   - **By hand:** extract the zip into the game folder, the one that contains `ProjectPBZ/`.
   Either way, the final path is
   `ProjectPBZ/PBZModLoader/mods/prologue-sanguine-replaces-wooden/main.js`.
4. Start the game.

**Verify your download (optional).** Each release has a `SHA256SUMS` file next to the zip. In
PowerShell, run `Get-FileHash .\prologue-sanguine-replaces-wooden-v1.1.0.zip` and compare the hash
with the one in `SHA256SUMS` (letter case doesn't matter). The zip also puts this README and a
`SHA256SUMS` in `ProjectPBZ/PBZModLoader/mods/`, next to the mod folder (not inside it, so the loader
ignores them). That `SHA256SUMS` lists the hash of this README and of each mod file.

To update, quit the game and replace the whole `prologue-sanguine-replaces-wooden` folder; don't merge
old and new files. Your Mods Menu settings are kept.
To disable, set `prologue-sanguine-replaces-wooden=0` under `[Mods]` in `ProjectPBZ/PBZModLoader/mods.ini`
(or turn **Enabled** off in Mods Menu).
To uninstall, quit the game and delete the folder.

## Settings

With Mods Menu installed, open **Settings > Mods Menu** (or press F9 in the world) and pick
**Prologue Sanguine Replaces Wooden Sanguine**.

| Setting | Default | What it does | When it applies |
| --- | --- | --- | --- |
| **Enabled** | On | Off gives the Wooden Sanguine back its own moves and look. | Next loading screen (reload your save) |
| **Prologue look** | On | Off keeps the Prologue moves with the wooden blade and trail. | Next loading screen (reload your save) |
| **Damage scale** | x1 | Multiplies the Wooden Sanguine's own damage multipliers (0.8), from x0.5 to x1.5 in steps of 0.05. x0.75 gives 0.6, x1.25 gives 1 (the default Sanguine). | Your next hit |

**Prologue look** and **Damage scale** are greyed out while **Enabled** is Off. **Restore defaults**
sets all three back. Mods Menu saves the values in
`%LOCALAPPDATA%\ProjectPBZ\Saved\PBZModsMenu\Settings\PrologueSanguineReplacesWooden.txt`.

## Tested with

| | Version |
| --- | --- |
| Phantom Blade Zero | Steam build 26936481 |
| [PBZModLoader](https://openmods.nexus/mods/kintaromodding/phantombladezero_pbzmodloader) (KintaroModding) | v2.2.0 |
| [Mods Menu](https://www.nexusmods.com/phantombladezero/mods/149) | 1.4.0 and 1.5.0 (API 5) |
| [UEMM](https://www.nexusmods.com/phantombladezero/mods/2) | 2.6.0 |
| UE4SS (installed with UEMM, needed by Mods Menu) | v4.0.0 (`30afe5ff`) |
| [Damage Lab](https://www.nexusmods.com/phantombladezero/mods/548) (testing only) | 1.0.1 |

Damage Lab is not needed to play. Its training dummy was used to measure the damage scale in the
in-game tests.

## Develop

```powershell
node scripts/fetch-game-api.cjs   # first time: download the SDK game types into vendor/game-api/ (needs Git)
npm ci          # install exact dependency versions (first time, or after package-lock.json changes)
npm run check   # strict type check of the mod and the tests, no output
npm test        # unit tests with coverage (fails under 90% line coverage)
npm run build   # clean dist/, type check, and write dist/prologue-sanguine-replaces-wooden/*.js
```

The SDK game types (`@pbz-mod-loader/game-api`, TypeScript declarations generated from the game) are not stored in
this repository: they are marked UNLICENSED. `scripts/fetch-game-api.cjs` downloads them from the
[PBZModLoader SDK](https://github.com/zoneoflkf/PBZModLoader) (`templates/ts-mod/vendor/game-api`) at a pinned
commit. They are only used to build; the mod zip never contains them.

`src/main.ts` is the entry point. Modules under `src/` are imported with relative paths
(`import { x } from './x'`) and are all copied into the mod folder by the build.

### Code layout and unit tests

Only `src/ueGame.ts` calls game APIs. Everything else works on the plain data types in `src/game.ts`,
so it can be tested without the game. Unit tests live in `test/` and run with [Vitest](https://vitest.dev).
The game's `ue` and `puerts` modules don't exist outside the game, so `vitest.config.mts` replaces them
with the fakes in `test/stubs/`.

Every log line starts with `[PBZMOD] prologue-sanguine-replaces-wooden [LEVEL]`. Lines are queued and written at
most 40 per second because the loader's log buffer is small; the mod only logs when something changes.

### Test in game

The full in-game test plan, with every case and its pass criteria, is in
[docs/testing/e2e-test-cases.md](docs/testing/e2e-test-cases.md). Record each round in
[docs/testing/results/](docs/testing/results/).

1. `npm run build`.
2. Copy `dist/prologue-sanguine-replaces-wooden/` into `ProjectPBZ/PBZModLoader/mods/`.
   Copy the folder itself, not `dist/`.
3. In game, press **Alt+F5** to hot reload all mods. No restart needed.
4. Read the log at `ProjectPBZ/PBZModLoader/loader.log` and search for
   `[PBZMOD] prologue-sanguine-replaces-wooden`. Useful search terms: `reload complete`, `reload blocked`, `stopped`.

Rules the loader enforces (details in the [template notes](docs/TEMPLATE-NOTES.zh-CN.md)):

- The mod starts by running `main.js` top to bottom. Export a `stop()` that clears every timer and
  event subscription, or hot reload is blocked.
- If the entry script throws on load, the loader won't retry it until you restart the game.
- Never leave a `main.ts` in the installed folder: the loader prefers it over `main.js`.
- Mod code runs inside the game (PuerTS), not Node. Don't use `fs`, `process` or `window`.

### Game API types

`vendor/game-api/` holds SDK 0.3.3 type declarations generated from the game (Steam build
`CL-302256_JKS-17280`). Import from `'ue'` and `'puerts'` for autocompletion.
Don't edit the generated files. Put declarations for APIs you've verified yourself in `types/custom.d.ts`.
Generated types are not proof an API works at runtime; check in game. See
the SDK README in `vendor/game-api/README.md` once downloaded.

## Workflow

- `master` always builds. Do work on a branch (`feature/...`, `fix/...`), open a pull request into `master`,
  and merge when CI is green and you've tested in game.
- **CI** (`.github/workflows/ci.yml`) runs on every push and pull request: install, type check, unit tests, build,
  and a check that `main.js` was produced. Each run keeps the mod zip for 14 days
  (`prologue-sanguine-replaces-wooden-ci-<commit>.zip`, under Artifacts on the run page). It has the same
  layout as a release zip, so UEMM can install it. Each run also keeps a **dev zip**
  (`prologue-sanguine-replaces-wooden-dev-<commit>.zip`) for test rounds: the same files plus
  `ProjectPBZ/PBZModLoader/watch-log.ps1`, the live colour viewer for `loader.log`. It comes from a pinned,
  hash-checked release of [pbz-test-round-page-skill](https://github.com/iMean-iZac/pbz-test-round-page-skill)
  (`scripts/fetch-dev-tools.cjs`, built by `scripts/package-dev.sh`). Release zips never contain it.
- **Releases** (`.github/workflows/release.yml`): bump `version` in `package.json`, merge it, then tag
  that commit and push the tag. Write the release notes in `docs/release-notes/vX.Y.Z.md` first
  (## Added / ## Changed / ## Fixed, leaving out a heading with nothing under it); without that file the release lists the merged pull requests. Replace `X.Y.Z` with the new version (for this release, `1.1.0`):

  ```powershell
  npm version X.Y.Z --no-git-tag-version   # updates package.json and package-lock.json
  git commit -am "Release vX.Y.Z"
  # after merging into master:
  git checkout master; git pull
  git tag vX.Y.Z
  git push origin vX.Y.Z
  ```

  The workflow refuses to release if the tag doesn't match `package.json`. It builds the mod and publishes
  a GitHub Release with `prologue-sanguine-replaces-wooden-vX.Y.Z.zip` and `SHA256SUMS` (the zip's hash).
  The zip holds `ProjectPBZ/PBZModLoader/mods/prologue-sanguine-replaces-wooden/` (`main.js` and its
  modules only), with this README and a `SHA256SUMS` of all those files next to it in `mods/`, so UEMM or a manual extract at the game root
  puts it in place. Packaging is done by `scripts/package-release.sh`, which CI also runs on every push.

## Project layout

```text
src/main.ts                   Mod entry point
src/mod.ts                    Timer, startup and stop() wiring
src/probe.ts                  Stage 1 probe logic (game-independent)
src/swap.ts                   Moveset and look swaps: apply, re-apply, restore (game-independent)
src/damage.ts                 Stage 4 damage probe: logs multipliers, quality and weapon power (game-independent)
src/settings.ts               Settings (Enabled, Prologue look, Damage scale), their defaults and the Mods Menu entry (game-independent)
src/modsMenu.ts               Registers the settings with Mods Menu and passes saved changes to the mod
src/damageScale.ts            Damage scale: scales the Wooden Sanguine's multipliers from saved originals (game-independent)
src/ueGame.ts                 The only file that calls game APIs (reads and edits configs)
src/game.ts                   Data types shared by the logic and the game adapter
src/logger.ts, src/names.ts   Logging and name helpers
test/                         Unit tests; test/stubs/ fakes the 'ue' and 'puerts' modules
docs/testing/                 In-game end-to-end test cases and test round results
docs/release-notes/           Release notes, used by the release workflow (docs/release-notes/vX.Y.Z.md)
docs/nexus-description.txt    Nexus Mods page description (BBCode)
docs/cover.webp               Cover image (README, Nexus Mods, openmods)
openmods.json, openmods.md    openmods listing
types/custom.d.ts             Your own verified API declarations
vendor/game-api/              Generated UE / PuerTS types (SDK, types only; downloaded, not stored)
scripts/fetch-game-api.cjs    Downloads vendor/game-api/ from the PBZModLoader SDK (pinned commit)
scripts/clean.cjs             Cleans dist/ before each build
scripts/package-release.sh    Builds the release zip (UEMM layout) and SHA256SUMS
scripts/fetch-dev-tools.cjs   Downloads the dev tools zip (watch-log.ps1) from a pinned skill release, SHA-256 checked
scripts/package-dev.sh        Builds the dev zip for test rounds: release zip + dev tools
docs/TEMPLATE-NOTES.zh-CN.md  Original SDK template notes (Chinese): loader rules, UI text tips
.github/                      CI, release workflow, PR template
dist/prologue-sanguine-replaces-wooden/    Build output (not committed)
```

## How this mod was made

This mod was developed with Claude Opus 5.5 (Anthropic). Every change that reaches the game was
checked by hand in game before it was merged:

- **In-game test cases:** [docs/testing/e2e-test-cases.md](docs/testing/e2e-test-cases.md), with the
  steps and pass criteria of each stage.
- **Test results:** [docs/testing/results/](docs/testing/results/), one file per test round, including
  the failed ones.
- **Unit tests:** [test/](test/), 227 tests with 100% line coverage, run by CI on every push.

## Thanks

- **S-GAME**, for making such a wonderful game.
- **zoneoflkf**, for the original [PBZModLoader](https://www.nexusmods.com/phantombladezero/mods/113) and its
  [SDK](https://github.com/zoneoflkf/PBZModLoader), and for answering my licence questions.
- **KintaroModding**, for the [PBZModLoader build](https://openmods.nexus/mods/kintaromodding/phantombladezero_pbzmodloader) this mod runs on.
- The authors of [Mods Menu](https://www.nexusmods.com/phantombladezero/mods/149),
  [UEMM](https://www.nexusmods.com/phantombladezero/mods/2) and
  [Damage Lab](https://www.nexusmods.com/phantombladezero/mods/548).

## Cover image

The cover is fan art made for this mod. It shows characters and weapons from Phantom Blade Zero.
Phantom Blade Zero, its characters, weapons and other assets belong to S-GAME. This mod is not
affiliated with or endorsed by S-GAME.

## Licence

The mod's code is under the [MIT licence](LICENSE). The SDK game types in `vendor/game-api/` are not
part of this repository: their author allows redistributing them, but they are still downloaded at
build time (see [Develop](#develop)). Phantom Blade Zero belongs to S-GAME.
