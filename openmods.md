# Prologue Sanguine Replaces Wooden Sanguine

The Wooden Sanguine fights and looks like the Sanguine from the Prologue's final fight, while staying a starter weapon. Optional Mods Menu settings: on/off, look, damage scale.

## What it does

A [PBZModLoader](https://openmods.nexus/mods/kintaromodding/phantombladezero_pbzmodloader) mod. It changes nothing on disk and does not touch your saves: everything happens in memory while the game runs.

- **Moves:** the Wooden Sanguine uses the Prologue Sanguine's moveset: attacks, combos, switch attacks and draw.
- **Look:** the Prologue Sanguine's blade, scabbard and swing trail.
- **Balance:** it keeps its own damage multipliers (0.8, against 1.0 for the default Sanguine and 1.62 for the Prologue one) and doesn't get the Infernal Red passive.
- **Settings:** with Mods Menu you can turn the mod or the look off and scale the damage in game (see How to use).
- **Unchanged:** its name and inventory picture, its sounds, and every other weapon, including the default Sanguine.

## How to install

1. Install [PBZModLoader](https://openmods.nexus/mods/kintaromodding/phantombladezero_pbzmodloader) v2.2.0 or newer. Optional: [Mods Menu](https://www.nexusmods.com/phantombladezero/mods/149) 1.4.0 or newer, for the settings.
2. Quit the game.
3. Download `prologue-sanguine-replaces-wooden-v<version>.zip` from the [latest release](https://github.com/iMean-iZac/prologue-sanguine-replaces-wooden/releases/latest) (also on [Nexus Mods](https://www.nexusmods.com/phantombladezero/mods/1900)).
4. Add the zip to [UEMM](https://www.nexusmods.com/phantombladezero/mods/2), or extract it into the game folder (the one that contains `ProjectPBZ`). The mod ends up in `ProjectPBZ/PBZModLoader/mods/prologue-sanguine-replaces-wooden/`.
5. Start the game.

To check that it runs: `ProjectPBZ/PBZModLoader/loader.log` has the line `[PBZMOD] prologue-sanguine-replaces-wooden [INFO] started (v<version>, ...)`.

To update, quit the game and replace the whole `prologue-sanguine-replaces-wooden` folder; your Mods Menu settings are kept. To turn it off, set `prologue-sanguine-replaces-wooden=0` under `[Mods]` in `ProjectPBZ/PBZModLoader/mods.ini`, or turn **Enabled** off in Mods Menu. To remove it, delete the folder.

## How to use

Nothing to do: hold the Wooden Sanguine. With Mods Menu, open **Settings > Mods Menu** (or press F9 in the world) and pick the mod:

| Setting | Default | What it does | When it applies |
|---|---|---|---|
| Enabled | On | Off gives the Wooden Sanguine back its own moves and look. | Next loading screen |
| Prologue look | On | Off keeps the Prologue moves with the wooden blade and trail. | Next loading screen |
| Damage scale | x1 | x0.5 to x1.5 on the Wooden Sanguine's own multipliers. x0.75 gives 0.6, x1.25 gives 1 (the default Sanguine). | Your next hit |

"Next loading screen" means: reload your save, without saving first, to see the change on a weapon you already hold. Without Mods Menu the defaults apply.

## Compatibility

- Game version: Steam build 26936481.
- Tested with PBZModLoader v2.2.0 (KintaroModding), Mods Menu 1.4.0 and 1.5.0, UEMM 2.6.0 and UE4SS v4.0.0.
- Other mods that change the Wooden Sanguine's moveset, look or damage multipliers: not tested together.

## Known issues

- **Tempered Sanguine:** once the default Sanguine is tempered into Infernal Rouge, the Wooden Sanguine becomes Infernal Rouge too: its Weapon Art gets Infernal Rouge's buff and recast attack. The game unlocks this from your tempering progress, not from the weapon, and the Prologue Sanguine's moveset is the same one Infernal Rouge uses.
- Turning the mod or the look on or off during play needs a save reload (without saving). The game sets up a weapon's moves when it goes into a slot, and the mod never moves weapons between slots.
- The Wooden Sanguine keeps its own sounds, name and inventory picture.

## How to build

Anyone can build this mod from its source code and check that the download matches it.

1. Install the tools: [Node.js](https://nodejs.org) 22 or newer (with npm) and [Git](https://git-scm.com). Packaging the zip also needs Bash, `zip` and `sha256sum` (Git Bash on Windows, or Linux).
2. Build it, from the repository root:

   ```sh
   node scripts/fetch-game-api.cjs   # downloads the SDK game types (build only, not shipped)
   npm ci                            # exact tool versions from package-lock.json (TypeScript 7.0.2)
   npm run build                     # type check and compile src/ to JavaScript
   scripts/package-release.sh prologue-sanguine-replaces-wooden v<version>
   ```

3. Find the files: the mod is in `dist/prologue-sanguine-replaces-wooden/`, and the zip `prologue-sanguine-replaces-wooden-v<version>.zip` with its `SHA256SUMS` is in the repository root.

To check a download: the zip holds `ProjectPBZ/PBZModLoader/mods/SHA256SUMS`, the hash of every mod file. Run `sha256sum -c SHA256SUMS` inside `ProjectPBZ/PBZModLoader/mods/` of your own build's zip, or compare the lines with your build's hashes. The zip itself differs between builds (file dates), the files inside it do not. The GitHub release is built by `.github/workflows/release.yml` with the same commands.

## Credits

- **S-GAME**, for making such a wonderful game.
- **zoneoflkf**, for the original [PBZModLoader](https://www.nexusmods.com/phantombladezero/mods/113) and its [SDK](https://github.com/zoneoflkf/PBZModLoader).
- **KintaroModding**, for the [PBZModLoader build](https://openmods.nexus/mods/kintaromodding/phantombladezero_pbzmodloader) this mod runs on.
- Developed with Claude Opus 5.5 (Anthropic), with every in-game change checked by hand: the [in-game test cases](docs/testing/e2e-test-cases.md), every [test round's results](docs/testing/results/) and the [unit tests](test/) are in this repository.

The cover is fan art made for this mod. Phantom Blade Zero, its characters, weapons and other assets belong to S-GAME. This mod is not affiliated with or endorsed by S-GAME. Code under the [MIT licence](LICENSE).
