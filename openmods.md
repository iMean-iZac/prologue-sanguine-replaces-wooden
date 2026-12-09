# Prologue Sanguine Replaces Wooden Sanguine

The Wooden Sanguine fights and looks like the Sanguine from the Prologue's final fight, while staying a starter weapon. Optional Mods Menu settings: on/off, look, damage scale.

## What it does

A [PBZModLoader](https://openmods.nexus/mods/kintaromodding/phantombladezero_pbzmodloader) mod. It changes nothing on disk and does not touch your saves: everything happens in memory while the game runs.

- **Moves:** the Wooden Sanguine uses the Prologue Sanguine's moveset: attacks, combos, switch attacks and draw.
- **Look:** the Prologue Sanguine's blade, scabbard and swing trail.
- **Balance:** it keeps its own damage multipliers (0.8, against 1.0 for the default Sanguine and 1.62 for the Prologue one) and doesn't get the Infernal Red passive.
- **Unchanged:** its name and inventory picture, its sounds, and every other weapon, including the default Sanguine.

## How to install

1. Install [PBZModLoader](https://openmods.nexus/mods/kintaromodding/phantombladezero_pbzmodloader) v2.2.0 or newer. Optional: [Mods Menu](https://www.nexusmods.com/phantombladezero/mods/149) 1.4.0 or newer for the settings.
2. Download `prologue-sanguine-replaces-wooden-v<version>.zip` from the latest release on GitHub.
3. Add the zip to [UEMM](https://www.nexusmods.com/phantombladezero/mods/2), or extract it into the game folder (the one that contains `ProjectPBZ/`). The mod ends up in `ProjectPBZ/PBZModLoader/mods/prologue-sanguine-replaces-wooden/`.
4. Start the game.

To check that it runs: `ProjectPBZ/PBZModLoader/loader.log` has the line `[PBZMOD] prologue-sanguine-replaces-wooden [INFO] started (v<version>, ...)`.

To update, replace the whole `prologue-sanguine-replaces-wooden` folder. To remove it, delete that folder.

## Settings

With Mods Menu, open **Settings > Mods Menu** (or F9 in the world) and pick the mod:

| Setting | Default | What it does | When it applies |
|---|---|---|---|
| Enabled | On | Off gives the Wooden Sanguine back its own moves and look. | Next loading screen |
| Prologue look | On | Off keeps the Prologue moves with the wooden blade and trail. | Next loading screen |
| Damage scale | x1 | x0.5 to x1.5 on the Wooden Sanguine's own multipliers (x0.75 gives 0.6). | Next hit |

Without Mods Menu the defaults apply. A toggle changed during play needs a save reload (without saving) to show.

## Compatibility

- Game version: Steam build 26936481.
- Tested with PBZModLoader v2.2.0, Mods Menu 1.4.0 and 1.5.0, UEMM 2.6.0 and UE4SS v4.0.0.
- Other mods that change the Wooden Sanguine's moveset, look or damage multipliers: not tested together.

## How it was made

Developed with Claude Opus 5.5 (Anthropic), with every in-game change checked by hand. The in-game test cases, every test round's results and the unit tests are in the repository (`docs/testing/` and `test/`).

## Credits

Thanks to S-GAME for making such a wonderful game, to zoneoflkf for the original PBZModLoader and its SDK, and to KintaroModding for the PBZModLoader build this mod runs on. The cover is fan art made for this mod; Phantom Blade Zero, its characters and weapons belong to S-GAME, and this mod is not affiliated with or endorsed by S-GAME. Code under the MIT licence.
