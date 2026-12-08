# Test round: 2026-12-07, v1.1.0 menu stage 2 (Mods Menu entry with Enabled and Prologue look)

- **Tester:** me
- **Mod commit / build:** f1aacaa (PR 11), log version `1.1.0-menu.2`
- **PBZModLoader version:** 1.0.5
- **Mods Menu:** 1.4.0
- **Saves used:** the Wooden Sanguine save (map `PBZ_Xigu_WP`), never saved

## Results

Cases are defined in [../e2e-test-cases.md](../e2e-test-cases.md). Times are local. Two
`ProjectPBZ/PBZModLoader/loader.log` copies: 14:19 to 14:35 (M2-0 to M2-6) and 14:38 (M2-5 restart).
An attempt on 2026-12-06 was not run cleanly and was redone from the start here.

| ID | Result | Notes |
| --- | --- | --- |
| M2-0 | pass | `settings: registered with Mods Menu 1.4.0 (API 5): Enabled=true Look=true` right after `started (v1.1.0-menu.2, ...)`, before `swap applied` and `appearance applied`; no `[ERROR]`, no Mods Menu issue or warning |
| M2-1 | pass | Entry, description, version, both toggles On, "Applies at the next loading screen" |
| M2-2 | pass | `settings changed: Enabled true -> false`, both restores and both reload warnings; wooden moves and look after the reload |
| M2-3 | pass | `settings changed: Enabled false -> true`, `swap re-applied (turned on in the settings)` and `appearance re-applied (turned on in the settings)`; Prologue moves and look after the reload |
| M2-4 | pass | `settings changed: Look true -> false` and only the look restored; Prologue moves with the wooden look after the reload |
| M2-6 | pass | Alt+F5: `entry removed from Mods Menu`, `stopped after 495 tick(s)`, `started`, `registered ... Enabled=true Look=false`, then `reload complete revision=1`; no `reload blocked`. Listed once in the menu. One change gave exactly one `settings changed: Look false -> true` |
| M2-5 | pass | Restart with Look Off: `registered ... Enabled=true Look=false`, `swap applied` and no `appearance applied`; Prologue moves with the wooden look. Look set back On afterwards |
| M2-7 | not run | Optional; the no-menu path is unchanged from M1-4 |

The M2-6 order note: `reload complete` comes after `registered`, because the mod registers while its
`main.js` starts and the loader logs `reload complete` once that start returns. The case text was
corrected after this round.

**Verdict:** PASSED.

## Log excerpt

```text
[14:19:50.018] [PBZMOD] prologue-sanguine-replaces-wooden [INFO] started (v1.1.0-menu.2, tick=1000ms): ...
[14:19:50.018] [PBZMOD] prologue-sanguine-replaces-wooden [INFO] settings: registered with Mods Menu 1.4.0 (API 5): Enabled=true Look=true
[14:23:21.111] [PBZMOD] prologue-sanguine-replaces-wooden [INFO] settings changed: Enabled true -> false
[14:23:21.111] [PBZMOD] prologue-sanguine-replaces-wooden [INFO] restored original moveset on Weapon_Hun_WoodenSword (7 field(s))
[14:23:21.111] [PBZMOD] prologue-sanguine-replaces-wooden [INFO] restored original look on Weapon_Hun_WoodenSword (2 field(s))
[14:25:34.552] [PBZMOD] prologue-sanguine-replaces-wooden [INFO] settings changed: Enabled false -> true
[14:25:34.552] [PBZMOD] prologue-sanguine-replaces-wooden [INFO] swap re-applied (turned on in the settings): Weapon_Hun_WoodenSword now uses Weapon_Hun_HeiMoShang_Prologue (7 field(s), equip abilities=44)
[14:26:50.456] [PBZMOD] prologue-sanguine-replaces-wooden [INFO] settings changed: Look true -> false
[14:26:50.456] [PBZMOD] prologue-sanguine-replaces-wooden [INFO] restored original look on Weapon_Hun_WoodenSword (2 field(s))
[14:28:49.461] [PBZMOD] prologue-sanguine-replaces-wooden [INFO] settings: entry removed from Mods Menu
[14:28:49.461] [PBZMOD] prologue-sanguine-replaces-wooden [INFO] stopped after 495 tick(s)
[14:28:49.561] [PBZMOD] prologue-sanguine-replaces-wooden [INFO] settings: registered with Mods Menu 1.4.0 (API 5): Enabled=true Look=false
[14:28:49.561] [PBZMOD] reload complete revision=1
[14:33:10.722] [PBZMOD] prologue-sanguine-replaces-wooden [INFO] settings changed: Look false -> true
[14:38:42.368] [PBZMOD] prologue-sanguine-replaces-wooden [INFO] settings: registered with Mods Menu 1.4.0 (API 5): Enabled=true Look=false
[14:38:48.498] [PBZMOD] prologue-sanguine-replaces-wooden [INFO] swap applied: Weapon_Hun_WoodenSword now uses Weapon_Hun_HeiMoShang_Prologue (7 field(s), equip abilities=44)
[14:40:20.403] [PBZMOD] prologue-sanguine-replaces-wooden [INFO] settings changed: Look false -> true
```
