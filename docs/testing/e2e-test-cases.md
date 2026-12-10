# End-to-end test cases (in game)

These are the manual tests run in Phantom Blade Zero before each stage is marked as passed.
Unit tests (`npm test`) cover the logic; these cases check that it works in the real game.

Record every test round as a new file in [`results/`](results/), copied from
[`results/TEMPLATE.md`](results/TEMPLATE.md). Never edit an old result file: add a new one, so the
history stays intact.

## File locations

All paths start from the game's `ProjectPBZ` folder. For a default Steam install that is
`C:\Program Files (x86)\Steam\steamapps\common\PBZ\ProjectPBZ`.

| File | Path |
| --- | --- |
| Mod folder (install here) | `ProjectPBZ/PBZModLoader/mods/prologue-sanguine-replaces-wooden/` (contains `main.js`) |
| Mod switches and loader settings | `ProjectPBZ/PBZModLoader/mods.ini` |
| Loader log | `ProjectPBZ/PBZModLoader/loader.log` (then `loader.1.log`, `loader.2.log`, ... past 8 MiB) |

### Keep `mods.ini` complete

Only change the line for this mod. If the `[Loader]` section (with `Version=1`) is missing, hot reload
fails with `hot reload preparation failed: Unsupported config version`. The default file used in
these tests is:

```ini
[Loader]
Enabled=1
Version=1
ReloadHotkey=Alt+F5
LogDirectoryLimitMiB=2048
LogRetentionRuns=10

[Mods]
prologue-sanguine-replaces-wooden=1
```

Use `prologue-sanguine-replaces-wooden=0` to disable the mod, `1` (or no line) to enable it.

## Requirements

| Requirement | Needed for | Required? |
| --- | --- | --- |
| PBZModLoader v2.2.0 (KintaroModding) installed, game launched once so `ProjectPBZ/PBZModLoader/` exists | Everything | Yes |
| A save (any point in the game) where you hold the **Wooden Sanguine** | All cases except S1-8 | Yes |
| A save just before the **Prologue final fight** (Sanguine) | S1-8 only | Optional |

The Wooden Sanguine can still be wielded after the Prologue, so any save holding it works.

## Each test round

1. Get the build: download `prologue-sanguine-replaces-wooden-dev-<commit>.zip` from the pull
   request's CI run (Artifacts). It is the release zip plus `ProjectPBZ/PBZModLoader/watch-log.ps1`
   (live colour log). `prologue-sanguine-replaces-wooden-ci-<commit>.zip` next to it is the
   release-identical zip. Or run `npm ci`, `npm run build` and `scripts/package-release.sh`.
2. Quit the game. Delete `ProjectPBZ/PBZModLoader/mods/prologue-sanguine-replaces-wooden/`, then add
   the zip with UEMM or extract it into the game folder (the one that contains `ProjectPBZ/`).
3. Start the game and run the cases below in order.
4. Open `ProjectPBZ/PBZModLoader/loader.log` (the PBZModLoader root folder; when it grows past 8 MiB
   the loader continues in `loader.1.log`, `loader.2.log`, ...). Check the first lines' timestamps
   match the run you just did, then search for `prologue-sanguine-replaces-wooden`.
5. Copy `results/TEMPLATE.md` to `results/YYYY-MM-DD-stageN.md`, tick each case, note the game build,
   and attach or paste the relevant log lines.

## Stage 1: read-only probe

The probe changes nothing in the game. It only writes to `ProjectPBZ/PBZModLoader/loader.log`.

| ID | Case | Steps | Expected result |
| --- | --- | --- | --- |
| S1-0 | Mod loaded | Start the game. | Log shows `[PBZMOD] loaded prologue-sanguine-replaces-wooden` and `[PBZMOD] ready loaded=N failed=0`, where N counts this mod. If it's missing, check the file is at `ProjectPBZ/PBZModLoader/mods/prologue-sanguine-replaces-wooden/main.js` and `prologue-sanguine-replaces-wooden` isn't `0` under `[Mods]` in `ProjectPBZ/PBZModLoader/mods.ini`. |
| S1-1 | Boot | Start the game. | Log shows `probe started` and no `ERROR` lines from the mod. |
| S1-2 | Main menu | Stay on the main menu for about 10 seconds. | Log shows a "no player yet" **warning** (not an error), and doesn't repeat it on every tick. |
| S1-3 | Holding Wooden Sanguine | Load the Wooden Sanguine save. | Log names the held weapon config path and lists its `GA_Hun_WoodenSword_...` or `GA_Hun_Young_...` abilities. |
| S1-4 | HeiMoShang lookup | Same session as S1-3. | Log shows a HeiMoShang config path and about 35 `GA_Hun_HeiMoShang_...` abilities. |
| S1-5 | Weapon change | Switch weapon, or reach a moment with no weapon in hand. | Log reports the new weapon or "no weapon" state. |
| S1-6 | Hot reload | Press **Alt+F5**. | Log shows `stopped`, then `reload complete`, no `reload blocked`, and the probe logs again. |
| S1-7 | Map change / save reload | Load another save or travel to another map. | Probe logs again after the new map loads. |
| S1-8 | Prologue final fight *(optional)* | Load the save before the final fight. | Log shows which config and abilities the Sanguine uses there, confirming HeiMoShang is the right source. |

**Stage 1 passes** when S1-0 to S1-7 pass (and S1-8 if that save is available).
Stage 2 is not started until Stage 1 has passed.

## Stage 2: moveset swap

The swap copies the abilities, combos and damage mapping of `Weapon_Hun_HeiMoShang_Prologue` onto
`Weapon_Hun_WoodenSword`, in memory only. The wooden look (Display Data) is kept. The probe from
Stage 1 keeps running, so every Stage 1 log line still appears.

The game grants a weapon's abilities when the weapon is put in a slot (pickup or save load), not
when it is drawn. Moving the weapon between slots from the mod mixed up the abilities (round 3), so
since v0.2.2 the mod never touches slots. The swap applies on the main menu, before a save loads.
Turning the mod off or on during play changes the config only. **Reload the save (without saving)**
to make the change reach a Wooden Sanguine you already have. The log says when a reload is needed:
`Weapon_Hun_WoodenSword is already in a slot: reload your save (without saving first) ...`.

The `granted weapon ability families` line shows which moveset the game has really granted:
`HeiMoShang=...` means swapped. The wooden moveset has no `HeiMoShang=` entry.

**Don't save the game while testing Stage 2.** The mod's changes are in memory only, so quitting the
game or reloading the save always undoes them; saving might not.

| ID | Case | Steps | Expected result |
| --- | --- | --- | --- |
| S2-0 | Build and swap start | Start the game and wait on the main menu. | `ProjectPBZ/PBZModLoader/loader.log` shows `started (v0.2.2, ...)` with `swap target=Weapon_Hun_WoodenSword source=Weapon_Hun_HeiMoShang_Prologue`, then `swap applied: Weapon_Hun_WoodenSword now uses Weapon_Hun_HeiMoShang_Prologue (10 field(s), equip abilities=44)` (7 field(s) since v0.4.1) and `Weapon_Hun_WoodenSword is not in a slot: the game grants the new moveset ...`. No `swap disabled` or `swap did not take effect` line. |
| S2-1 | Moves swapped | Load the Wooden Sanguine save, hold it. Do the full light chain, heavy chain, dash attack and draw attack. | Every attack plays the HeiMoShang move; the model stays wooden. `granted weapon ability families` includes `HeiMoShang=`. The default Sanguine (`Weapon_Hun_Tang`) still plays its own moves. |
| S2-2 | Hits land | Attack an enemy with the swapped moves. | Attacks deal damage (hitboxes work). |
| S2-3 | Other weapons untouched | Equip any other weapon and attack. | Its normal moveset plays. |
| S2-4 | Switch away and back | Switch from the Wooden Sanguine to another weapon and back, three times. | Still swapped. `granted weapon abilities=N` shows the same N each time the Wooden Sanguine is in hand (no duplicates piling up). |
| S2-5 | Disable restores | Set `prologue-sanguine-replaces-wooden=0` under `[Mods]` in `ProjectPBZ/PBZModLoader/mods.ini` (keep the `[Loader]` section), save the file, press **Alt+F5**. Then reload the save from the menu **without saving**. | Log shows `restored original moveset on Weapon_Hun_WoodenSword (10 field(s))` (7 since v0.4.1), then `Weapon_Hun_WoodenSword is already in a slot: reload your save (without saving first) to get the original moveset`, then `disabled prologue-sanguine-replaces-wooden`. After the save reload, the Wooden Sanguine plays its original wooden moves, the default Sanguine plays its own moves, and `granted weapon ability families` has no `HeiMoShang=`. |
| S2-6 | Re-enable | Set it back to `1`, press **Alt+F5**, then reload the save without saving. | Log shows `swap applied` and `... is already in a slot: reload your save ... to get the new moveset`. After the save reload the moves are swapped again, with the same `granted weapon abilities` count as in S2-4. The default Sanguine is unchanged. |
| S2-7 | Persistence | Change map, reload a save, die and respawn. | Moves are still swapped after each one. A `swap re-applied (target config was reloaded)` line may appear; that is expected. No `[ERROR]` lines. |
| S2-8 | Cold start | Quit and restart the game, load the save. | Swap is active without any manual step (`swap applied` in the log). |
| S2-9 | Stress | Switch weapons rapidly and attack during loading transitions. | No crash, no T-pose, no `[ERROR]` lines from the mod. |

**Stage 2 passes** when all of S2-0 to S2-9 pass.

## Stage 3: look

Stage 3 also copies the **Display Data** and **Trails** of `Weapon_Hun_HeiMoShang_Prologue` onto
`Weapon_Hun_WoodenSword`, in memory only. Display Data holds the weapon actor class (the model),
the scabbard mesh and the sockets the weapon and scabbard attach to. Trails holds the swing trail
effects (added after round 1, where the trail was still wooden). Sounds are not copied. The moveset swap from Stage 2
is unchanged and runs separately. The name and inventory picture are not changed (Stage 4).

The look follows the same rule as the moves: it applies on the main menu, before a save loads.
After a change during play (Alt+F5), reload the save without saving. The log prints the Wooden
Sanguine's own look once (`appearance: original look of Weapon_Hun_WoodenSword: display=...`)
and then the new one, so the two can be compared.

Since v0.3.2 the mod keeps the originals in an untouched duplicate of the Wooden Sanguine's config,
and checks after a restore that the look matches the original. A mismatch logs
`restored look of Weapon_Hun_WoodenSword does not match its original. Quit the game without saving.`
If no duplicate can be made, the look is not applied at all
(`appearance not applied: ... is left unchanged`).

**Don't save the game while testing Stage 3.**

| ID | Case | Steps | Expected result |
| --- | --- | --- | --- |
| S3-0 | Start | Quit the game fully. Install v0.3.2, with `prologue-sanguine-replaces-wooden=1` in `ProjectPBZ/PBZModLoader/mods.ini`. Start the game and wait on the main menu. | `ProjectPBZ/PBZModLoader/loader.log` shows `started (v0.3.2, ...)` with `look target=Weapon_Hun_WoodenSword source=Weapon_Hun_HeiMoShang_Prologue`, then `swap applied: ...`, `appearance: original look of Weapon_Hun_WoodenSword: display=...`, `appearance applied: Weapon_Hun_WoodenSword now looks like Weapon_Hun_HeiMoShang_Prologue (2 field(s), display=...; trails=...)` and two `... is not in a slot ...` lines. No `[ERROR]` line. |
| S3-1 | New look | Load the Wooden Sanguine save. Look at the weapon sheathed, then drawn, then sheathed again. Swing it (light and heavy attacks). | The weapon in hand, the sheathed weapon and the scabbard look like the Prologue Sanguine, not wood. Nothing floats or is misplaced (sockets correct). The swing trail is the Sanguine trail, not the wooden one. |
| S3-2 | Moves still swapped | Repeat S2-1 and S2-4 with the Wooden Sanguine. | HeiMoShang moves; `granted weapon abilities=N` stays the same across switches. |
| S3-3 | Default Sanguine untouched | Switch to the default Sanguine (`Weapon_Hun_Tang`). | Its own look and its own moves. |
| S3-4 | Disable restores | Set `prologue-sanguine-replaces-wooden=0`, save `mods.ini`, press **Alt+F5**, then reload the save without saving. | Log shows `restored original moveset on Weapon_Hun_WoodenSword`, `restored original look on Weapon_Hun_WoodenSword (2 field(s))`, the `... already in a slot: reload your save ...` lines, then `disabled prologue-sanguine-replaces-wooden`, and no `does not match its original` line. After the reload, the Wooden Sanguine is **visible** and wooden again, with its wooden trail and moves. The default Sanguine is unchanged. |
| S3-5 | Re-enable | Set it back to `1`, press **Alt+F5**, then reload the save without saving. | Log shows `swap applied` and `appearance applied`. After the reload, the new look and the HeiMoShang moves are both back. |
| S3-6 | Persistence | Change map, die and respawn, then quit and restart the game and load the save. | Look and moves stay applied after each one. An `appearance re-applied (target config was reloaded)` line may appear; that is expected. |
| S3-7 | Stress | Switch weapons rapidly, draw and sheathe during loading transitions, open the inventory. | No crash, no T-pose, no missing or invisible weapon, no `[ERROR]` line from the mod. |

**Stage 3 passes** when all of S3-0 to S3-7 pass. The item name and inventory picture still say
Wooden Sanguine in this stage.

## Stage 4: damage tuning

Stage 4 has two steps, each tested in game: a read-only **damage probe** (v0.4.0), then the
**tuning** itself (v0.4.1), designed from the probe's numbers and agreed by me before coding.
The passive removal (`GA_HeiMoShang_RebornPassive`) is part of step 2.

### Step 1: damage probe (v0.4.0)

The probe changes nothing. Once the asset registry is ready, and before the swaps on that same
tick, it logs for `Weapon_Hun_WoodenSword`, `Weapon_Hun_HeiMoShang_Prologue` and `Weapon_Hun_Tang`:
`quality` / `shachiQuality` (QualityMultiplier / ShachiQualityMultiplier), Weapon Attack Multipliers,
Weapon Attack Multipliers Normalized and Attack Type Mapping. When the player appears, and after each
map change, it logs the game's own `GetWeaponPower` for all three:
`weapon power on <map>: Weapon_Hun_WoodenSword=... (shachi ...), ...`.

| ID | Case | Steps | Expected result |
| --- | --- | --- | --- |
| S4-0 | Probe at start | Quit the game fully. Install v0.4.0 (`prologue-sanguine-replaces-wooden=1`). Start the game and wait on the main menu. | `ProjectPBZ/PBZModLoader/loader.log` shows `started (v0.4.0, ...)`, then `damage[Weapon_Hun_WoodenSword] (original) quality=... shachiQuality=...` and the three lists for it, then the same for `Weapon_Hun_HeiMoShang_Prologue` and `Weapon_Hun_Tang`, all **before** `swap applied`. No `weapon config not found`, no `[ERROR]`. |
| S4-1 | Weapon power | Load the save. | One `weapon power on PBZ_Xigu_WP: ...` line with a number (not `?`) for each of the three weapons. |
| S4-2 | Nothing else changed | Repeat S3-1 to S3-3 quickly. | Look, trail and moves as in Stage 3; default Sanguine unchanged. |
| S4-3 | Damage reference (optional, helps step 2) | Hit the same enemy with a few light and heavy attacks, once with the Wooden Sanguine and once with the default Sanguine. Note the damage numbers if the game shows them, or how many hits it takes. | Notes sent with the log. |

**Step 1 passes** when S4-0 to S4-2 pass. Then the tuning values are proposed from the numbers.

### Step 2: tuning (v0.4.1)

My decision: the Wooden Sanguine keeps **its own damage multipliers** (physical 0.8, anger 0.8;
the default Sanguine has 1.0 / 1.0, the Prologue 1.62 / 1.2), and **its own passives**, so
`GA_HeiMoShang_RebornPassive` is no longer granted. The moveset swap now copies 7 fields instead of
10 (no Weapon Attack Multipliers, no ...Normalized, no Equip Passive Abilities). A live, editable
value is planned for a later Mod Menu stage.

| ID | Case | Steps | Expected result |
| --- | --- | --- | --- |
| S4-4 | Start | Quit the game fully. Install v0.4.1. Start the game and wait on the main menu. | Log shows `started (v0.4.1, ...)`, the damage blocks as in S4-0, then `swap applied: Weapon_Hun_WoodenSword now uses Weapon_Hun_HeiMoShang_Prologue (7 field(s), equip abilities=44)` and `appearance applied`. No `[ERROR]`. |
| S4-5 | Passive gone | Load the save, hold the Wooden Sanguine, and do what made the passive proc before. | The passive never procs. The `held[Weapon.Slot.Main] Equip Passive Abilities` line no longer lists `GA_HeiMoShang_RebornPassive`. |
| S4-6 | Damage lower | Hit the same enemy as in S4-3 with the same light and heavy attacks. | Each hit does less than in S4-3. Roughly half, since the multiplier drops from 1.62 to 0.8. Moves, look and trail unchanged. |
| S4-7 | Default Sanguine unchanged | Repeat S4-3 with the default Sanguine. | Same damage as in S4-3. |
| S4-8 | Disable and re-enable | Set `prologue-sanguine-replaces-wooden=0`, press **Alt+F5**, reload the save without saving; then `=1`, **Alt+F5**, reload again. | Wooden look, moves and damage after the first reload. Prologue moves, Sanguine look and the tuned damage after the second. No `does not match its original` line. |
| S4-9 | Regression | Change map, die and respawn, cold start. | Everything still applied. No `[ERROR]`. |

**Stage 4 passes** when S4-0 to S4-2 (step 1) and S4-4 to S4-9 pass.

## Release v1.0.0: rename check

The mod ID changed from `weapon-moveset-tuner` to `prologue-sanguine-replaces-wooden` (folder,
`mods.ini` key, log prefix, release zip). Stage 1 to 4 cases above use the new ID.

| ID | Case | Steps | Expected result |
| --- | --- | --- | --- |
| R1-0 | Old copy removed | Quit the game. Delete `ProjectPBZ/PBZModLoader/mods/weapon-moveset-tuner/` and the `weapon-moveset-tuner=...` line in `ProjectPBZ/PBZModLoader/mods.ini`. Copy the new `prologue-sanguine-replaces-wooden` folder into `ProjectPBZ/PBZModLoader/mods/`. | Only the new folder is in `mods/`. |
| R1-1 | New ID loads | Start the game and wait on the main menu. | Log shows `[PBZMOD] loaded prologue-sanguine-replaces-wooden`, then `[PBZMOD] prologue-sanguine-replaces-wooden [INFO] started (v1.0.0, ...)`, `swap applied ... (7 field(s), ...)` and `appearance applied`. No line mentions `weapon-moveset-tuner`. |
| R1-2 | Still works | Load the save: Prologue moves, look and trail, tuned damage, no passive. Default Sanguine unchanged. | As in Stage 4. |
| R1-3 | Disable by new key | Set `prologue-sanguine-replaces-wooden=0`, Alt+F5, reload the save without saving. | `disabled prologue-sanguine-replaces-wooden`; wooden weapon after the reload. |

| R1-4 | Sounds | Swing, hit an enemy, draw and sheathe with the Wooden Sanguine, then the same with the default Sanguine. | The mod doesn't copy `Sounds`, so the Wooden Sanguine keeps its own weapon sounds. I decide whether they're acceptable for v1.0 or whether copying the Prologue sounds goes on the roadmap. |

**The release check passes** when R1-0 to R1-4 pass.

## v1.1.0 menu stage 1: Mods Menu probe

v1.1.0 adds settings in Mods Menu. Mods Menu 1.x runs its own script loader, and its script mods
register through `globalThis.PBZModsMenu`. This mod runs in PBZModLoader, so the probe checks whether
that object is visible from here. It is read-only: it registers nothing, and the moveset, look and
damage stay as in v1.0. The result decides how stage 2 connects to the menu.

The probe logs `modsmenu: looking for globalThis.PBZModsMenu for up to 30 s (read-only)` on the first
tick, then exactly one outcome:

- `modsmenu: found after N tick(s): version=..., register=..., unregister=..., toast=...`, followed by
  `modsmenu: keys (N): ...`. A `not usable as is, missing function(s): ...` warning may follow.
- `modsmenu: globalThis.PBZModsMenu not found after 30 s (...); related globals: ...` if it never shows up.

Extra requirement: Mods Menu 1.4.0 installed (as used for Infernal Rouge Unbound). Its own log is
`%LOCALAPPDATA%\ProjectPBZ\Saved\PBZModsMenuLoader-log.txt`.

| ID | Case | Steps | Expected result |
| --- | --- | --- | --- |
| M1-0 | Start with Mods Menu | Quit the game fully. Install this build into `ProjectPBZ/PBZModLoader/mods/prologue-sanguine-replaces-wooden/`. Start the game with Mods Menu enabled and wait on the main menu for 40 seconds. | `ProjectPBZ/PBZModLoader/loader.log` shows `started (v1.1.0-menu.1, ...)`, the `looking for` line, then exactly one `found` or `not found` line (plus the `keys` line when found). No `[ERROR]` from the mod. |
| M1-1 | v1.0 behavior unchanged | Load the Wooden Sanguine save (don't save). | `swap applied ... (7 field(s), ...)` and `appearance applied` as in v1.0; Prologue moves, look and trail; default Sanguine unchanged. |
| M1-2 | Menu unaffected | Press F9 (or open Settings, Mods Menu). | Mods Menu opens and lists its other mods as before. This mod does not appear yet (expected for stage 1). |
| M1-3 | Hot reload | Press **Alt+F5**. | `stopped`, then `reload complete`, no `reload blocked`. The `looking for` line and one outcome line appear again, with the same outcome as M1-0. |
| M1-4 | Without Mods Menu *(optional)* | Quit, disable or move Mods Menu aside, start the game, wait 40 seconds. | One `not found` line; the mod works as in M1-1. |

**Menu stage 1 passes** when M1-0 to M1-3 pass. Send the `modsmenu` lines from `loader.log` with the
result: they choose between registering directly (found, with `register=function`) and the fallbacks
in the plan.

## v1.1.0 menu stage 2: Mods Menu entry with Enabled and Look

Menu stage 1 showed that `globalThis.PBZModsMenu` is visible from PBZModLoader, so the mod now
registers its own entry with `PBZModsMenu.register()`. Two toggles, both On by default (v1.0):

- **Enabled:** Off restores the Wooden Sanguine's own moveset and look.
- **Prologue look:** Off keeps the Prologue moves with the wooden blade and trail. Greyed out while
  Enabled is Off.

Both say "Applies at the next loading screen": like turning the mod off in `mods.ini`, a change
reaches a weapon already in a slot only after the save is reloaded (the mod never moves weapons
between slots). Mods Menu saves the values in
`%LOCALAPPDATA%\ProjectPBZ\Saved\PBZModsMenu\Settings\PrologueSanguineReplacesWooden.txt`.

To reload without saving: open the System menu, quit to the title screen, then load the save again.

| ID | Case | Steps | Expected result |
| --- | --- | --- | --- |
| M2-0 | Start | Quit the game fully. Install this build into `ProjectPBZ/PBZModLoader/mods/prologue-sanguine-replaces-wooden/` (replace the folder). Start the game with Mods Menu 1.4.0 and wait on the main menu for 10 seconds. | `ProjectPBZ/PBZModLoader/loader.log` shows `started (v1.1.0-menu.2, ...)`, then `settings: registered with Mods Menu 1.4.0 (API 5): Enabled=true Look=true`, then later `swap applied ...` and `appearance applied ...`. No `[ERROR]`, no `settings: Mods Menu issue` or `warning` line. |
| M2-1 | Menu entry | Open Settings, Mods Menu tab (or F9 later in the world). Highlight the mod's row, then open it. | The list has **Prologue Sanguine Replaces Wooden Sanguine**; its details show the description and version `1.1.0-menu.2`. The page has **Enabled** (On), **Prologue look** (On) and Restore defaults. Each toggle's help ends with "Applies at the next loading screen." |
| M2-2 | Enabled off | Load the Wooden Sanguine save (don't save) and hold the Wooden Sanguine. F9, set **Enabled** to Off, close the menu. Then reload the save without saving. | At the change: `settings changed: Enabled true -> false`, `restored original moveset ...`, `restored original look ...` and two `already in a slot: reload your save` warnings. **Prologue look** is greyed out and says "Turn Enabled on to change this." After the reload: the Wooden Sanguine has its own moves, blade and trail. |
| M2-3 | Enabled on | F9, set **Enabled** to On, close the menu, reload the save without saving. | `settings changed: Enabled false -> true`, then `swap re-applied (turned on in the settings)` and `appearance re-applied (turned on in the settings)` on the next tick. After the reload: Prologue moves, blade and trail. |
| M2-4 | Look alone | F9, set **Prologue look** to Off, close the menu, reload the save without saving. | `settings changed: Look true -> false` and `restored original look ...` only (no moveset restore). After the reload: Prologue moves with the wooden blade and trail. |
| M2-5 | Kept after a restart | Leave **Prologue look** Off. Quit the game fully. Open `%LOCALAPPDATA%\ProjectPBZ\Saved\PBZModsMenu\Settings\PrologueSanguineReplacesWooden.txt`, then start the game. | The file has `Look=Off`. The log shows `registered with ... Enabled=true Look=false`, then `swap applied` and **no** `appearance applied`. Loading the save gives Prologue moves with the wooden look. Then set **Prologue look** back to On (Restore defaults works too) and reload. |
| M2-6 | Hot reload | In the world, press **Alt+F5**, wait 5 seconds, then F9. Change **Prologue look** once and close the menu. | Log: `settings: entry removed from Mods Menu`, `stopped after N tick(s)`, then `started (...)` and `registered with Mods Menu ...` again, then `reload complete` (the loader writes it after the new start returns). No `reload blocked`. The menu lists the mod **once**, with the values kept. The change gives exactly **one** `settings changed` line (no leftover subscriber from before the reload). |
| M2-7 | Without Mods Menu *(optional)* | Quit, move `PBZ/platform/steam/hid.dll` to the Desktop, start the game, wait 40 seconds, load the save (don't save). Quit and put `hid.dll` back. | One `settings: Mods Menu not found after 30 s; using defaults (Enabled=true Look=true)` line; the mod works as in v1.0. |

**Menu stage 2 passes** when M2-0 to M2-6 pass. Send the full `loader.log` of the session (save a
copy before each new game start: the loader starts it fresh).

## v1.1.0 menu stage 3: Damage scale

A third row, **Damage scale**, multiplies the Wooden Sanguine's own damage multipliers (both
"Weapon Attack Multipliers" maps). Slider from x0.50 to x1.50 in steps of 0.05, default x1.00
(the v1.0 damage). x0.75 gives physical and anger 0.8 → 0.6 (normalized physical 1.12 → 0.84);
x1.25 gives 1.0, the default Sanguine's value. Deflect stays 0. The values are always computed
from the originals saved before the first change, so changing the slider several times never
compounds. x1.00, **Enabled** Off and a hot reload write the exact originals back. Greyed out while
Enabled is Off.

Round 1 (build `1.1.0-menu.3`) found the change is **live**: the game reads the multipliers on each
hit, so x0.75 gave 75% before any reload. Build `1.1.0-menu.3.1` makes the row apply at once (no
"Applies at the next loading screen"), drops the "reload your save" line after a damage change, and
is checked with M3-10 to M3-14 below. M3-0 to M3-9 describe round 1 as it was run.

Measure with Damage Lab's dummy (F7, Combat mode off, same accessories) and the same attack string
each time; note the round's total damage.

| ID | Case | Steps | Expected result |
| --- | --- | --- | --- |
| M3-0 | Start | Quit the game fully. Install this build into `ProjectPBZ/PBZModLoader/mods/prologue-sanguine-replaces-wooden/` (replace the folder). Start the game and wait on the main menu for 10 seconds. | `ProjectPBZ/PBZModLoader/loader.log` shows `started (v1.1.0-menu.3, ...)`, then `settings: registered with Mods Menu 1.4.0 (API 5): Enabled=true Look=true DamageScale=1.00`, then `swap applied` and `appearance applied`. **No** `damage scale` line at x1.00 (the maps are not touched). No `[ERROR]`, no Mods Menu `issue` or `warning` line. |
| M3-1 | Slider | Open the mod's page in the Mods Menu tab. | Third row **Damage scale**, drawn as a slider showing `x1`. Left and right step by 0.05 (`x0.95`, `x0.9`, ...) and stop at `x0.5` and `x1.5`. The help mentions 0.8 and ends with "Applies at the next loading screen." Set it back to `x1` before closing. |
| M3-2 | Reference, then x0.75 live and after a reload | Load the save (don't save), hold the Wooden Sanguine and note the damage of the chosen move (**reference**). Then F9, set **Damage scale** to `x0.75`, close the menu, and hit a **different, fresh** enemy of the same type with the same move. Then reload without saving and hit the first enemy again. | At the change: `settings changed: DamageScale 1.00 -> 0.75`, then on the next tick `damage scale: original multipliers of Weapon_Hun_WoodenSword: ... PhysicalDamage=0.8 ...`, `damage scale x0.75 applied to Weapon_Hun_WoodenSword: Weapon Attack Multipliers AngerDamage=0.6, DeflectDamage=0, PhysicalDamage=0.6; Normalized ...` and `Weapon_Hun_WoodenSword is in a slot: if its damage did not change, reload your save ...`. After the reload the hit does about **75%** of the reference. Note whether the hit **before** the reload was already lower (live) or still the reference (needs a reload). |
| M3-3 | Back to x1.00 | F9, set **Damage scale** to `x1`, close, reload without saving, same enemy and move. | `settings changed: DamageScale 0.75 -> 1.00` and `damage scale x1.00: restored the original multipliers of Weapon_Hun_WoodenSword: ... PhysicalDamage=0.8 ...`. Same damage as the reference. |
| M3-4 | No compounding | Set `x0.75`, close; set `x1.25`, close; set `x0.75`, close. Reload without saving, same enemy and move. | Three `applied` lines: `x0.75 ... PhysicalDamage=0.6`, `x1.25 ... PhysicalDamage=1`, `x0.75 ... PhysicalDamage=0.6` (never 0.45 or 0.75). Damage as in M3-2 after the reload. |
| M3-5 | Default Sanguine unchanged | With `x0.75` still set, switch to the default Sanguine (or load a save that has it) and hit the same enemy with the same move. | Same damage as with the default Sanguine before (S4-7). No `damage scale` line names another weapon. |
| M3-6 | Enabled off restores | F9, set **Enabled** to Off, close, reload without saving. Then **Enabled** back On, close, reload. | At Off: `settings changed: Enabled true -> false`, the two `restored original ...` lines and `damage scale x1.00: restored the original multipliers ...`. **Damage scale** is greyed out with "Turn Enabled on to change this." and keeps `x0.75`. After the first reload: wooden moves, look and the reference damage. At On: `swap re-applied`, `appearance re-applied` and `damage scale x0.75 applied ...`; after the second reload: Prologue moves and 75% damage. |
| M3-7 | Kept after a restart | Leave `x0.75`. Quit the game fully. Open `%LOCALAPPDATA%\ProjectPBZ\Saved\PBZModsMenu\Settings\PrologueSanguineReplacesWooden.txt`, then start the game and load the save. | The file has `DamageScale=0.75`. The log shows `registered with ... DamageScale=0.75` and, once the registry is ready, `damage scale x0.75 applied ...` (without `re-applied`). 75% damage. |
| M3-8 | Hot reload | In the world, with `x0.75`, press **Alt+F5** and wait 5 seconds. | Before `stopped after N tick(s)`: `damage scale: restored the original multipliers of Weapon_Hun_WoodenSword`. After `started (...)` and `registered ... DamageScale=0.75`: `reload complete`, then `damage scale x0.75 applied ...` again on the next tick. No `[ERROR]`. |
| M3-9 | Reset | Restore defaults on the mod's page (or set `x1`), close, reload without saving. | `damage scale x1.00: restored the original multipliers ...`. Reference damage. |

### Round 2: the slider applies at once (build 1.1.0-menu.3.1)

| ID | Case | Steps | Expected result |
| --- | --- | --- | --- |
| M3-10 | Start | Quit the game fully. Replace `ProjectPBZ/PBZModLoader/mods/prologue-sanguine-replaces-wooden/` with this build. Start the game, wait 10 seconds on the main menu, load the save (don't save), press F7. | `started (v1.1.0-menu.3.1, ...)` and `registered ... DamageScale=1.00` (set the slider to `x1` first if it is not). No `[ERROR]`, no Mods Menu `issue` or `warning`. |
| M3-11 | Help text | Open the mod's page in the Mods Menu tab. | The page description says moves and look change when the save loads and damage changes right away. The **Damage scale** help ends with "Takes effect on your next hit, no reload needed." and **no** "Applies at the next loading screen." The two toggles still say it. |
| M3-12 | x0.75 at once | In the world, measure the **reference** at `x1`. F9, set `x0.75`, close, measure again **without reloading**. | `settings changed: DamageScale 1.00 -> 0.75`, `damage scale x0.75 applied ... PhysicalDamage=0.6`, and **no** `in a slot` or `reload your save` line after it. The second measurement is **75%** of the reference. |
| M3-13 | x1 at once | F9, set `x1`, close, measure without reloading. | `damage scale x1.00: restored the original multipliers ... PhysicalDamage=0.8`, no `reload your save` line. Reference damage. |
| M3-14 | Hot reload | Set `x0.75`, press **Alt+F5**, wait 5 seconds, measure. | `damage scale: restored the original multipliers`, `stopped after`, `started (v1.1.0-menu.3.1`, `registered ... DamageScale=0.75`, `reload complete`, then `damage scale x0.75 applied`. 75% damage. Set `x1` again at the end. |

**Menu stage 3 passes** when M3-0 to M3-9 (round 1) and M3-10 to M3-14 (round 2) pass. Send the full `loader.log` of the session and the
damage numbers you noted (reference, x0.75 before and after the reload, default Sanguine).

## Release v1.1.0

Checks the release zip itself, installed the way a player would, on top of the menu stage 3 build.
Keep the Mods Menu values you have (they should survive the update). Measure with Damage Lab's dummy
as in menu stage 3 (F4 clear, F7 summon again after each reload, Combat mode off, same accessories,
same attack string). Reload without saving: System menu, quit to the title screen, load the save.

| ID | Case | Steps | Expected result |
| --- | --- | --- | --- |
| R2-0 | Upgrade from the zip | Quit the game fully. Delete `ProjectPBZ/PBZModLoader/mods/prologue-sanguine-replaces-wooden/`. Extract `prologue-sanguine-replaces-wooden-v1.1.0.zip` into the game folder (the one that contains `ProjectPBZ/`), or add it with UEMM. | `ProjectPBZ/PBZModLoader/mods/` has the `prologue-sanguine-replaces-wooden/` folder (`main.js` and its modules, no `README.md` or `SHA256SUMS` inside it), plus `README.md` and `SHA256SUMS` next to it after a manual extract (UEMM installs only the mod folder and may skip those two). `ProjectPBZ/PBZModLoader/mods.ini` is unchanged. |
| R2-1 | Start | Start the game and wait 10 seconds on the main menu. | `ProjectPBZ/PBZModLoader/loader.log` shows `started (v1.1.0, ...)` (no `-menu` suffix), then `settings: registered with Mods Menu 1.4.0 (API 5): Enabled=... Look=... DamageScale=...` with the values you had before the update. No `[ERROR]`, no Mods Menu `issue` or `warning` line. The mod's page in Mods Menu shows version `1.1.0`. |
| R2-2 | Plays as v1.0 at x1 | Set the three settings to On / On / `x1` if they aren't (reload if you changed a toggle). Load the save, hold the Wooden Sanguine, F7, run the attack string. Then switch to the default Sanguine. | `swap applied` and `appearance applied`. Prologue moves, blade and trail. The string does **400** on the dummy. The default Sanguine looks and fights as usual. |
| R2-3 | Settings | F9: set **Damage scale** to `x0.75`, close, run the string without reloading. Then set **Prologue look** Off, close, reload. Then **Enabled** Off, close, reload. Then **Restore defaults**, close, reload. | `x0.75`: `damage scale x0.75 applied ... PhysicalDamage=0.6` and **300** at once. Look Off: after the reload, Prologue moves with the wooden blade and trail. Enabled Off: after the reload, the wooden moves and look, and `damage scale x1.00: restored the original multipliers`. Restore defaults: Prologue moves and look, 400. |
| R2-4 | Without Mods Menu | Quit. Move `PBZ/platform/steam/hid.dll` to the Desktop. Start the game, wait 40 seconds, load the save, F7, run the string. Quit and put `hid.dll` back. | `settings: Mods Menu not found after 30 s; using defaults (Enabled=true Look=true DamageScale=1.00)`. Prologue moves and look, **400**. |
| R2-5 | Hot reload | In the world, press **Alt+F5** and wait 5 seconds. | `stopped after N tick(s)`, `started (v1.1.0, ...)`, `registered with Mods Menu ...`, then `reload complete`. No `reload blocked`, no `[ERROR]`. |

**The v1.1.0 release check passes** when R2-0 to R2-5 pass. Send the full `loader.log` of the session
and the damage numbers.

## v1.2.0 stage 1: Weapon Art probe

v1.2.0 lets the Wooden Sanguine use a different Weapon Art. The first target is Infernal Rouge's
recast attack on its own (one press, attack, no buff). This stage only reads: it logs how the Wooden
Sanguine, the Prologue Sanguine, `Weapon_Hun_HeiMoShang` and the default Sanguine bind their inputs to
abilities (`Weapon Combos`), and what tags their non-combo abilities need. Moves, look and damage stay
exactly as in v1.1.0.

The probe runs once, a few seconds after the start, and logs for each of the four configs:

- `art[<config>] (original|swapped) N input(s), N abilities, equip tags=[...]`
- one `art[<config>] input <InputAction> #<n> (<binding>, p=<priority>): actions=[Tag->Ability ...]`
  line per binding entry, with `; when <Tag>: ...` for the triggers used while a tag is on;
- one `art[<config>] ability <GA_...> [<list>]: tags=[...] requires=[...] grants=[...] cost=... cooldown=...`
  line per ability that is not a combo string (no `GA_..._A`, `_AAB`, `_B_Dash`...);

then one `art diff <InputAction>: ...` line per input whose moves differ between the weapons (weapon
family removed, so `*_C` means `GA_Hun_<weapon>_C`), and a final
`art probe done: 4 of 4 config(s) read, N input(s) differ: ...`.

| ID | Case | Steps | Expected result |
| --- | --- | --- | --- |
| A1-0 | Start | Quit the game fully. Install this build into `ProjectPBZ/PBZModLoader/mods/prologue-sanguine-replaces-wooden/` (replace the folder). Start the game and wait 10 seconds on the main menu. | `ProjectPBZ/PBZModLoader/loader.log` shows `started (v1.1.0+art-probe.1, ...)`, four `art[...]` header lines with `art[Weapon_Hun_WoodenSword] (original)`, then `art probe done: 4 of 4 config(s) read`. No `[ERROR]`, no `art probe failed`. |
| A1-1 | Art input found | Search `loader.log` for `art diff`. | At least one `art diff` line where the Wooden Sanguine and the default Sanguine show one move (likely `*_C`) and the two HeiMoShang configs show another (likely `*_C1`, maybe with a `when <Tag>:` part for the recast). |
| A1-2 | Art abilities readable | Search for `ability GA_Hun_HeiMoShang_C1` and `ability GA_Hun_HeiMoShang_Reborn`. | Both lines exist as `[INFO]` with a `tags=[...]` list (not a `[WARN] ... no class default object`). |
| A1-3 | v1.1.0 behaviour unchanged | Load the Wooden Sanguine save (don't save). Use the Weapon Art once, then again while its buff is on. | `swap applied` and `appearance applied` as before. The Art behaves as in v1.1.0: first press starts the buff, the second press during the buff launches the recast attack. Note which happens on each press. |
| A1-4 | Hot reload | In the world, press **Alt+F5** and wait 5 seconds. | `stopped after N tick(s)`, a new `started (...)`, the `art[...]` lines and `art probe done` again, then `reload complete`. No `reload blocked`, no `[ERROR]`. |

**Stage 1 passes** when A1-0 to A1-4 pass. Send every line containing `art[` or `art ` from
`loader.log` with the result: they decide how stage 2 rebinds the Art.

## v1.2.0 stage 1, round 2: Weapon Art probe 2 and the Reborn passive test

Round 1 found that the Weapon Art is one ability tagged `Ability.Action.Hun.CombatArt.Atk01` on every
weapon, outside `Weapon Combos`. The buff (`GA_Hun_Tang_Buff`) is on the heavy attack while the stance
key is held and needs `CharacterState.WeaponUpgrade.Tang.CanBuff`; the Wooden Sanguine doesn't have it.
`GA_Hun_HeiMoShang_Reborn` is bound to no input, and the Prologue's passive
`GA_HeiMoShang_RebornPassive` is not copied by the swap. The swapped Wooden Sanguine showed no recast.

Probe 2 (`art-probe.2`) changes the log and adds one test toggle:

- one `art summary <config> (original|swapped): art=[...] buff=[...] recast=[...] passives=[...]` line
  per config (each ability with `on <InputAction>` or `unbound`, and its required tags); the full
  input and ability dump only appears with debug logging;
- `art scan: N other weapon config(s), 4 per tick`, then one `art scan <config>: ...` line for each
  other main weapon config that has a buff, a recast (Reborn) or passive abilities, then
  `art scan done: N config(s) read, K with buff/recast/passives, F failed; art tags=[...]`;
- Mods Menu toggle **Reborn passive (test)** (key `RebornPassiveTest`, Off by default, needs a save
  reload). On: the Wooden Sanguine also gets the Prologue's `Equip Passive Abilities`. The log says
  `reborn passive test applied: ...` and, when turned off again, `restored original passives on ...`.

| ID | Case | Steps | Expected result |
| --- | --- | --- | --- |
| A2-0 | Start | Quit the game fully. Replace `ProjectPBZ/PBZModLoader/mods/prologue-sanguine-replaces-wooden/` with this build. Start the game and wait 30 seconds on the main menu. | `started (v1.1.0+art-probe.2, ...)`, four `art summary` lines, `art probe done: 4 of 4`, `art scan: N other weapon config(s)` and `art scan done: ...`. No `[ERROR]`, no `art probe failed`. |
| A2-1 | Short log | Look at the `art` lines in the watch-log. | About 4 summary lines, 1 to 3 `art diff` lines, the scan lines and the two done lines. No `input IA_...` or `ability GA_...` lines. |
| A2-2 | Scan complete | Search for `art scan done`. | `0 failed` (or only a few), and the `art tags=[...]` list. Send all `art scan` lines. |
| A2-3 | Toggle off (default) | Open Mods Menu: **Reborn passive (test)** is Off. Load the Wooden Sanguine save (don't save). Use the Weapon Art twice, then hold the stance key and press the heavy attack. | No `reborn passive test applied` line. Same behaviour as round 1 (no recast). |
| A2-4 | Toggle on | In Mods Menu turn **Reborn passive (test)** On. Go back to the title screen and load the save again (don't save). Repeat the A2-3 inputs. | `reborn passive test applied: ...` with the original passives logged. Note what each input does: buff? recast? |
| A2-5 | Toggle off again | Turn **Reborn passive (test)** Off, reload the save (don't save). | `restored original passives on Weapon_Hun_WoodenSword`. Behaviour back to A2-3. |
| A2-6 | Hot reload | In the world, press **Alt+F5** and wait 30 seconds. | `stopped after N tick(s)`, a new `started (...)`, the summary lines, `art probe done`, `art scan done`, then `reload complete`. No `reload blocked`, no `[ERROR]`. |

**Round 2 passes** when A2-0 to A2-6 pass. A2-4 says whether the Reborn passive brings the recast.
