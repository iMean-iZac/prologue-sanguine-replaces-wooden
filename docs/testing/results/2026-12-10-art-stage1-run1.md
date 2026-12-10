# Test round: 2026-12-10, v1.2.0 stage 1 (Weapon Art probe), run 1

- **Tester:** me
- **Mod commit / build:** ba473ee (1.1.0+art-probe.1, PR 6), installed with UEMM
- **Game build:** Steam
- **PBZModLoader version:** 2.2.0 (KintaroModding)
- **Saves used:** Wooden Sanguine save (backpack `[Tang, WoodenSwordHun]`, default Sanguine not tempered)

## Results

| ID | Result | Notes |
| --- | --- | --- |
| A1-0 | pass | `started (v1.1.0+art-probe.1, ...)`, four `art[...]` headers, Wooden `(original)`, `art probe done: 4 of 4 config(s) read`. No `[ERROR]`. |
| A1-1 | pass (criterion wrong) | `art diff` lines exist, but the Art is not in Weapon Combos (see findings). The log is too dense to read in the live viewer. |
| A1-2 | pass | `GA_Hun_HeiMoShang_C1` and `GA_Hun_HeiMoShang_Reborn` read with their tags. |
| A1-3 | pass (finding) | Moves and look as in v1.1.0. There is **no recast** on the Wooden Sanguine with the Prologue moveset. |
| A1-4 | pass (from the log) | `stopped after 512 tick(s)`, `started`, `reload complete`, then `art probe done`. Not marked on the page because the viewer did not highlight `art probe done`. |

**Verdict:** PASSED (probe works). The plan for stage 2 changes.

## Findings

- **The Weapon Art is one ability, not an input binding.** Each weapon has exactly one ability tagged
  `Ability.Action.Hun.CombatArt.Atk01`: `GA_Hun_WoodenSword_C`, `GA_Hun_Tang_C`, `GA_Hun_HeiMoShang_C1`
  (no cost, no cooldown, no required tags on the class defaults). Weapon Combos only hold the light and
  heavy strings. Swapping the Art = swapping that ability in Equip Abilities.
- **Buff:** `GA_Hun_Tang_Buff` (tag `Ability.Action.Hun.Special.Tang.Buff`), bound to heavy attack while
  holding stance, and only with `CharacterState.WeaponUpgrade.Tang.CanBuff`. The Prologue, HeiMoShang and
  default Sanguine configs have it; the Wooden Sanguine does not.
- **Reborn:** `GA_Hun_HeiMoShang_Reborn` (tag `Ability.Action.Hun.HeiMoShang.Reborn`) is not bound to any
  input in Weapon Combos. Both HeiMoShang configs also have the passive `GA_HeiMoShang_RebornPassive`,
  which the swap does not copy (Stage 4 choice).
- Infernal Rouge's two-state Art (buff, then a recast attack) is therefore not visible in these four
  configs alone: likely tempering state plus the Reborn passive. Next: find where it lives.

## Log excerpt

```text
[16:05:23.175] [INFO] art[Weapon_Hun_HeiMoShang_Prologue] ability GA_Hun_HeiMoShang_C1 [Equip Abilities]: tags=[Ability.Action.Hun.CombatArt.Atk01] grants=[Ability.Action.Hun.CombatArt.Atk01] cost=none cooldown=none
[16:05:22.218] [INFO] art[Weapon_Hun_WoodenSword] ability GA_Hun_WoodenSword_C [Equip Abilities]: tags=[Ability.Action.Hun.CombatArt.Atk01] grants=[Ability.Action.Hun.CombatArt.Atk01] cost=none cooldown=none
[INFO] art[Weapon_Hun_Tang] ability GA_Hun_Tang_C [Equip Abilities]: tags=[Ability.Action.Hun.CombatArt.Atk01] grants=[Ability.Action.Hun.CombatArt.Atk01] cost=none cooldown=none
[INFO] art[Weapon_Hun_HeiMoShang_Prologue] input IA_AttackH_Press #1 (AIM_HeiMoShang_HeavyAttack, p=3) "上Buff": actions=[Ability.Action.Hun.Special.Tang.Buff->GA_Hun_Tang_Buff req=[CharacterState.Space.Ground, CharacterState.AbilityState.Stance.HoldingStanceKey, CharacterState.WeaponUpgrade.Tang.CanBuff]]
[INFO] art[Weapon_Hun_HeiMoShang_Prologue] ability GA_HeiMoShang_RebornPassive [Equip Passive Abilities]: tags=[] cost=none cooldown=none
[16:14:10.302] [INFO] stopped after 512 tick(s)
[16:14:10.353] [PBZMOD] reload complete revision=1
[16:14:15.393] [INFO] art probe done: 4 of 4 config(s) read, 3 input(s) differ: IA_AttackH_Press, IA_AttackL_Press, IA_Execution
```
