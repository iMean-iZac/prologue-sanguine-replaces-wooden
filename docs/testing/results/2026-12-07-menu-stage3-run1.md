# Test round: 2026-12-07, v1.1.0 menu stage 3 (Damage scale slider)

- **Tester:** me
- **Mod commit / build:** e8d4eac (PR 12), log version `1.1.0-menu.3`
- **PBZModLoader version:** 1.0.5
- **Mods Menu:** 1.4.0
- **Damage measured with:** Damage Lab (UE4SS), its hit-only dummy (F7), Combat mode off, same light-attack
  string each time
- **Saves used:** the Wooden Sanguine save (map `PBZ_Xigu_WP`), never saved

## Results

Cases are defined in [../e2e-test-cases.md](../e2e-test-cases.md). Times are local. Two game sessions in
one `ProjectPBZ/PBZModLoader/loader.log` capture: 18:41 to 19:19 (M3-0 to M3-6) and 19:20 to 19:25
(M3-7 to M3-9). One Damage Lab CSV (18:59, x0.75 after reload, 12 hits, total 300).

| ID | Result | Notes |
| --- | --- | --- |
| M3-0 | pass | `started (v1.1.0-menu.3, ...)`, `registered ... DamageScale=1.00`, swap and look applied, no damage scale line, no `[ERROR]` or Mods Menu issue. Damage Lab panel shown. Note: with a scale other than x1 saved, a damage scale line appears on the main menu (expected, see M3-7) |
| M3-1 | pass | Third row "Damage scale", x1, steps of 0.05, stops at x0.5 and x1.5 (log: `x1.50 applied`, `x0.50 applied`) |
| M3-2 | pass | `DamageScale 0.80 -> 0.75`, `x0.75 applied ... PhysicalDamage=0.6`, the "is in a slot" line; `original multipliers` was logged at the first change (x1.05, 18:44:57). Damage: reference 400, x0.75 **before** reload 300, after reload 300 = exactly 75 %. **The change applies live**, no reload needed |
| M3-3 | pass | `0.75 -> 1.00` (via 0.90 and 0.95), `x1.00: restored ... PhysicalDamage=0.8`, reference damage after the reload |
| M3-4 | pass | Applied lines with 0.6, then 1 (x1.25), then 0.6; never 0.45. Damage 300 after the reload |
| M3-5 | pass | Default Sanguine (`Tang`, 19:08) 280 at x0.75; no damage scale line names another weapon, and the Tang multipliers were never written. No S4-7 number to compare with, so the damage check rests on the log |
| M3-6 | pass | Off: moveset, look and multipliers restored (`x1.00: restored`), wooden moves 312 over 5 hits [52.8, 35.2, 80, 80]. On: all three re-applied, `x0.75 applied`, Prologue moves 300. The slider cannot be moved while Enabled is Off but does not look greyed out (Mods Menu's style for a disabled row) |
| M3-7 | pass | Restart: `registered ... DamageScale=0.75`, then `original multipliers` and `x0.75 applied` (not `re-applied`); 300 |
| M3-8 | pass | Alt+F5: `entry removed`, `damage scale: restored the original multipliers`, `stopped after 91 tick(s)`, `started`, `registered ... DamageScale=0.75`, `reload complete revision=1`, then `x0.75 applied` on the next tick. No `[ERROR]` |
| M3-9 | pass | Restore defaults: `0.75 -> 1.00`, `x1.00: restored`; 400 after the reload |

Damage numbers (Damage Lab, same string of light attacks, totals per round):

| Round | Total | Hits | vs reference |
| --- | --- | --- | --- |
| Reference x1 | 400 | 32, 24, 32, 44 per instance | 100 % |
| x0.75 before reload | 300 | 24, 18, 24, 33 | 75 % |
| x0.75 after reload | 300 | 24, 18, 24, 33 | 75 % |
| x0.75 after restart | 300 | 24, 18, 24, 33 | 75 % |
| Reset to x1 | 400 | 32, 24, 32, 44 | 100 % |
| Default Sanguine, x0.75 set | 280 | 60, 40, 80, 20 | not scaled |

Order note for M3-8: `x0.75 applied` comes after `reload complete`, because the scale is applied on the
mod's first tick after it starts. The case text listed it before; the behaviour is right.

No `re-applied (target config was reloaded)` line in either session: the game kept the written
multipliers across save loads.

Damage Lab names the Wooden Sanguine "ROUGE INFERNAL" in its CSV, because it now uses the Prologue
moveset (HeiMoShang abilities). Its `mult` column stays 1.0: the weapon multiplier is part of `base`.

**Verdict:** PASSED. Follow-up: since the damage change is live, the slider can apply now instead of at
the next loading screen, and the "reload your save" hint for damage is not needed.

## Log excerpt

```text
[18:42:11.874] [INFO] started (v1.1.0-menu.3, tick=1000ms): swap target=Weapon_Hun_WoodenSword source=Weapon_Hun_HeiMoShang_Prologue, ...
[18:42:11.874] [INFO] settings: registered with Mods Menu 1.4.0 (API 5): Enabled=true Look=true DamageScale=1.00
[18:44:57.259] [INFO] damage scale: original multipliers of Weapon_Hun_WoodenSword: ... PhysicalDamage=0.8; Normalized ... PhysicalDamage=1.12
[18:50:27.982] [INFO] settings changed: DamageScale 0.80 -> 0.75
[18:50:27.982] [INFO] damage scale x0.75 applied to Weapon_Hun_WoodenSword: ... PhysicalDamage=0.6; Normalized ... PhysicalDamage=0.84
[18:50:27.982] [INFO] Weapon_Hun_WoodenSword is in a slot: if its damage did not change, reload your save (without saving first) to get the x0.75 damage
[19:05:02.601] [INFO] damage scale x1.25 applied to Weapon_Hun_WoodenSword: ... PhysicalDamage=1
[19:05:09.793] [INFO] damage scale x0.75 applied to Weapon_Hun_WoodenSword: ... PhysicalDamage=0.6
[19:11:13.270] [INFO] settings changed: Enabled true -> false
[19:11:13.270] [INFO] damage scale x1.00: restored the original multipliers of Weapon_Hun_WoodenSword: ... PhysicalDamage=0.8
[19:13:24.212] [INFO] damage scale x0.75 applied to Weapon_Hun_WoodenSword: ... PhysicalDamage=0.6
[19:20:45.282] [INFO] settings: registered with Mods Menu 1.4.0 (API 5): Enabled=true Look=true DamageScale=0.75
[19:20:51.867] [INFO] damage scale x0.75 applied to Weapon_Hun_WoodenSword: ... PhysicalDamage=0.6
[19:22:30.707] [INFO] damage scale: restored the original multipliers of Weapon_Hun_WoodenSword
[19:22:30.707] [INFO] stopped after 91 tick(s)
[19:22:30.808] [PBZMOD] reload complete revision=1
[19:22:33.732] [INFO] damage scale x0.75 applied to Weapon_Hun_WoodenSword: ... PhysicalDamage=0.6
[19:24:32.366] [INFO] damage scale x1.00: restored the original multipliers of Weapon_Hun_WoodenSword: ... PhysicalDamage=0.8
```
