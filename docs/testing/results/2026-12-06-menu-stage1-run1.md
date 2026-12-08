# Test round: 2026-12-06, v1.1.0 menu stage 1 (Mods Menu probe)

- **Tester:** me
- **Mod commit / build:** 2cdcdc2 (PR 10, CI artifact `prologue-sanguine-replaces-wooden-2cdcdc2...`), log version `1.1.0-menu.1`
- **PBZModLoader version:** 1.0.5
- **Mods Menu:** 1.4.0 (with the UE4SS Bridge 1.4.0 installed), plus `AAModPanelLink` in its Mods folder
- **Saves used:** the Wooden Sanguine save (map `PBZ_Xigu_WP`), never saved

## Results

Cases are defined in [../e2e-test-cases.md](../e2e-test-cases.md). Times are local. The log is the
PowerShell copy of `ProjectPBZ/PBZModLoader/loader.log` for two game starts: 21:34 with Mods Menu
(M1-0 to M1-3) and 21:45 without it (M1-4).

| ID | Result | Notes |
| --- | --- | --- |
| M1-0 | pass | Mods Menu loaded first, then `chain: the other script loader's start module ran`; `modsmenu: found after 1 tick(s): version=1.4.0, register=function, unregister=function, toast=function`; no `[ERROR]` |
| M1-1 | pass | `swap applied ... (7 field(s), equip abilities=44)` and `appearance applied`; Prologue moves, look and trail in game |
| M1-2 | pass | F9 opens Mods Menu as before; this mod is not listed (expected) |
| M1-3 | pass | Alt+F5 at 21:41: `stopped after 358 tick(s)`, `reload complete revision=1`, no `reload blocked`; the probe found the menu again after 1 tick. The restore and re-apply with the weapon in a slot logged the known save-reload warnings |
| M1-4 | pass | `hid.dll` moved aside: `modsmenu: globalThis.PBZModsMenu not found after 30 s`; related globals were only PBZModLoader's and `puerts`; mod worked as in M1-1 |

**Verdict:** PASSED. `globalThis.PBZModsMenu` is visible from PBZModLoader (both run in one script
environment in chain mode), so stage 2 registers directly with `PBZModsMenu.register()`.

## Log excerpt

```text
[21:35:01.177] [PBZModsMenu] loaded PBZModsMenu
[21:35:01.227] [PBZModsMenu] loaded AAModPanelLink (stop export, no start confirmation)
[21:35:01.278] [PBZModsMenu] runtime ready: 2 loaded, 0 failed
[21:35:01.278] [PBZMOD] bootstrap entered
[21:35:01.378] [PBZMOD] ready loaded=1 failed=0
[21:35:01.378] [PBZModsMenu] chain: the other script loader's start module ran
[21:35:07.560] [PBZMOD] prologue-sanguine-replaces-wooden [INFO] swap applied: Weapon_Hun_WoodenSword now uses Weapon_Hun_HeiMoShang_Prologue (7 field(s), equip abilities=44)
[21:35:07.560] [PBZMOD] prologue-sanguine-replaces-wooden [INFO] modsmenu: looking for globalThis.PBZModsMenu for up to 30 s (read-only)
[21:35:07.560] [PBZMOD] prologue-sanguine-replaces-wooden [INFO] modsmenu: found after 1 tick(s): version=1.4.0, register=function, unregister=function, toast=function
[21:35:07.560] [PBZMOD] prologue-sanguine-replaces-wooden [INFO] modsmenu: keys (12): __modPanelLink, api, open, push, register, selfTest, settingsPath, toast, unregister, value, values, version
[21:41:17.097] hot reload published revision=1
[21:41:17.900] [PBZMOD] prologue-sanguine-replaces-wooden [INFO] stopped after 358 tick(s)
[21:41:17.951] [PBZMOD] reload complete revision=1
[21:41:20.923] [PBZMOD] prologue-sanguine-replaces-wooden [INFO] modsmenu: found after 1 tick(s): version=1.4.0, register=function, unregister=function, toast=function
[21:46:22.716] [PBZMOD] prologue-sanguine-replaces-wooden [INFO] modsmenu: looking for globalThis.PBZModsMenu for up to 30 s (read-only)
[21:46:51.156] [PBZMOD] prologue-sanguine-replaces-wooden [WARN] modsmenu: globalThis.PBZModsMenu not found after 30 s (Mods Menu missing, or it runs in another script environment); related globals: __PBZModLoader, __pbzBuffStoreState, __tgjsFindModule, __tgjsLoadModule, __tgjsRequestJitModuleMethod, __tgjsSearchModule, puerts
```
