# Test round: 2026-12-10, v1.2.0 stage 1 (Weapon Art probe 2), run 2

- **Tester:** me
- **Mod commit / build:** 96359ec dev zip (same mod code as 5ba7180, 1.1.0+art-probe.2, PR 6)
- **Game build:** Steam
- **PBZModLoader version:** 2.2.0 (KintaroModding), Mods Menu 1.5.0
- **Saves used:** Wooden Sanguine save (backpack `[Tang, WoodenSwordHun]`, default Sanguine not tempered)

## Results

| ID | Result | Notes |
| --- | --- | --- |
| A2-0 | pass | `started (v1.1.0+art-probe.2, ...)`, four `art summary` lines, `art probe done: 4 of 4`, `art scan: 82 other weapon config(s)`, `art scan done`. No `[ERROR]`. |
| A2-1 | pass | Short log: 4 summaries, 3 `art diff`, scan lines, two done lines. |
| A2-2 | pass | `art scan done: 82 config(s) read, 52 with buff/recast/passives, 0 failed`. |
| A2-3 | pass | Toggle off: no recast. The stance + heavy step was unclear on the page. |
| A2-4 | pass (finding) | `reborn passive test re-applied`, then a save reload: granted weapon abilities 78 -> 79, so the passive was granted. Behaviour same as A2-3: **no recast**. |
| A2-5 | not run | The log ends after the A2-4 reload. (An early on/off at the title screen did log `restored original passives`.) |
| A2-6 | not run | Hot reload was covered in round 1. |

**Verdict:** PASSED (probe 2 works). The Reborn passive alone does not bring the recast.

## Findings

- **Reborn passive is not enough.** With `GA_HeiMoShang_RebornPassive` granted, the Wooden Sanguine still
  has no recast.
- **Buffs need a tempering tag.** Every stance + heavy buff needs `CharacterState.WeaponUpgrade.<Weapon>.CanBuff`
  (Tang, Double, Iron), except `GA_Hun_LuanYing_Buff`. The saved default Sanguine is not tempered.
- **Same pattern elsewhere:** `Weapon_XuKongHuaShan` has `GA_XuKongHuaShan_Reborn` (unbound) plus
  `GA_XuKongHuaShan_RebornPassive`, like HeiMoShang.
- **An Art can be bound in Weapon Combos:** `Weapon_Hun_JueYing` binds `GA_Hun_Double_JueYing_C` (Atk01,
  ground, needs `Ability.Action.Stance`) and `GA_Hun_Double_JueYing_C_Air` to `IA_CombatArt`. All other Arts
  are unbound (started outside Weapon Combos).
- **Two-step Arts exist:** `Weapon_Hun_ChiZheCanJian` has `GA_Hun_ChiZheCanJian_C`, `_C_ToZui` (needs
  `HuaQianXiao.PreZui`) and `_C_Zui` (needs `HuaQianXiao.ZuiJian`); `Weapon_Hun_LuanYing_Evolution` has a
  second Art needing `LuanYing.SnapSoul`.
- **Art tags seen:** `CombatArt.Atk01`, `Atk02`, `Atk03`, `JueYing.Air`. The configs with Atk02/Atk03 were
  not logged (they have no buff, recast or passive). Long lines are wrapped onto continuation lines, not cut.
- **Reborn:** `GA_Hun_HeiMoShang_Reborn` (tag `Ability.Action.Hun.HeiMoShang.Reborn`) is unbound on both
  HeiMoShang configs.
- **Later in the session** (same log): Enabled off/on and Look off/on all logged and needed a reload as
  expected. The last load had Look off, so the Wooden Sanguine's own trails were back. The Prologue config has
  no trails of its own (all `none`): its trail comes from the Prologue blade itself.

Full log: project files `v1.2.0-art/stage1-run2-watch-log.txt`.
