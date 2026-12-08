# Test round: 2026-12-07, v1.1.0 menu stage 3, round 2 (the damage scale applies at once)

- **Tester:** me
- **Mod commit / build:** 960e406 (PR 12), log version `1.1.0-menu.3.1`
- **PBZModLoader version:** 1.0.5
- **Mods Menu:** 1.4.0
- **Damage measured with:** Damage Lab (UE4SS), its hit-only dummy (F7), Combat mode off, the same attack
  string as round 1
- **Saves used:** the Wooden Sanguine save (map `PBZ_Xigu_WP`), never saved

## Results

Cases are defined in [../e2e-test-cases.md](../e2e-test-cases.md). Times are local. One
`ProjectPBZ/PBZModLoader/loader.log` capture, 19:39 to 19:48, with **no save load after the first one**
(no `player state changed` line after 19:41:56), so every damage change below was measured live.

| ID | Result | Notes |
| --- | --- | --- |
| M3-10 | pass | `started (v1.1.0-menu.3.1, ...)`, `registered ... DamageScale=1.00`, no `[ERROR]`, no Mods Menu issue |
| M3-11 | pass | Description and Damage scale help as expected; no "Applies at the next loading screen" on Damage scale |
| M3-12 | pass | Marked "not run" on the page by mistake; the run is in the log and the damage sheet. `DamageScale 0.80 -> 0.75`, `x0.75 applied ... PhysicalDamage=0.6` (19:44:29), no `in a slot` or `reload your save` line. 400 → 300 without a reload (75 %) |
| M3-13 | pass | `x1.00: restored ... PhysicalDamage=0.8` (19:46:26), no reload line; 400 without a reload |
| M3-14 | pass | Alt+F5: `damage scale: restored the original multipliers`, `stopped after 417 tick(s)`, `started (v1.1.0-menu.3.1`, `registered ... DamageScale=0.75`, `reload complete revision=1`, then `original multipliers` and `x0.75 applied` (19:47:40); 300. Set back to x1 at the end (19:48:04) |

No `in a slot: if its damage did not change` line anywhere in the log (the moveset and look reload
warnings after toggling Enabled are expected and unchanged).

| Round | Total | vs reference |
| --- | --- | --- |
| Reference x1 | 400 | 100 % |
| x0.75 at once | 300 | 75 % |
| x1 at once | 400 | 100 % |
| After hot reload, x0.75 | 300 | 75 % |

**Verdict:** PASSED. With round 1, menu stage 3 passes.

## Log excerpt

```text
[19:40:22.152] [INFO] started (v1.1.0-menu.3.1, tick=1000ms): swap target=Weapon_Hun_WoodenSword source=Weapon_Hun_HeiMoShang_Prologue, ...
[19:40:22.152] [INFO] settings: registered with Mods Menu 1.4.0 (API 5): Enabled=true Look=true DamageScale=1.00
[19:44:29.011] [INFO] settings changed: DamageScale 0.80 -> 0.75
[19:44:29.011] [INFO] damage scale x0.75 applied to Weapon_Hun_WoodenSword: ... PhysicalDamage=0.6; Normalized ... PhysicalDamage=0.84
[19:46:26.554] [INFO] damage scale x1.00: restored the original multipliers of Weapon_Hun_WoodenSword: ... PhysicalDamage=0.8
[19:47:37.632] [INFO] damage scale: restored the original multipliers of Weapon_Hun_WoodenSword
[19:47:37.632] [INFO] stopped after 417 tick(s)
[19:47:37.682] [INFO] started (v1.1.0-menu.3.1, tick=1000ms): ...
[19:47:37.682] [INFO] settings: registered with Mods Menu 1.4.0 (API 5): Enabled=true Look=true DamageScale=0.75
[19:47:37.682] [PBZMOD] reload complete revision=1
[19:47:40.654] [INFO] damage scale x0.75 applied to Weapon_Hun_WoodenSword: ... PhysicalDamage=0.6
[19:48:04.974] [INFO] damage scale x1.00: restored the original multipliers of Weapon_Hun_WoodenSword: ... PhysicalDamage=0.8
```
