# Roadmap

v1.0.0 does what the mod is for: the Wooden Sanguine fights and looks like the Prologue Sanguine,
tuned as a starter weapon. v1.1.0 adds the Mods Menu settings and the damage scale. Everything still
open below is optional and planned for later versions. Each item is
a stage: plan and pass criteria first, unit tests and logging, in-game test cases in
`docs/testing/e2e-test-cases.md`, and one squash commit.

## Sounds (patch)

Not checked for v1.0. If the Wooden Sanguine's own sounds don't fit the Prologue moves, copy the
Prologue Sanguine's `Sounds` field with the look, the same way as the trail. It would be a small
patch release (1.0.1).

## Weapon Art (in progress, v1.2.0)

Let the Wooden Sanguine use a Weapon Art chosen in Mods Menu instead of sharing the HeiMoShang Art
(the one Infernal Rouge has). The first target is Infernal Rouge's recast attack on its own: its Art
has two states (a buff, then a recast attack during the buff that ends it), and I want only the
attack. The Art seems to be one ability (`GA_Hun_HeiMoShang_C1`, `GA_Hun_Tang_C`,
`GA_Hun_WoodenSword_C`) plus one input entry in Weapon Combos.

- **Stage 1 (read-only probe):** log the input bindings and the ability tags of the Wooden Sanguine,
  the Prologue, HeiMoShang and the default Sanguine, to find the Art input, which ability is the buff
  and which the recast, and whether the recast only starts while the buff is on.
- **Stage 2 (the swap):** inside the moveset swap, point the Art input at the chosen Art; a
  **Weapon Art** choice in Mods Menu (Prologue by default), applied at the next save reload.

## Done in v1.1.0

- **Mod Menu live settings:** a Mods Menu entry with **Enabled**, **Prologue look** and
  **Damage scale**, saved by Mods Menu. The toggles apply at the next loading screen (see Known
  limits); the damage scale applies on the next hit.
- **Damage scale:** x0.5 to x1.5 on top of the Wooden Sanguine's own 0.8, always computed from the
  saved originals (x0.75 gives 0.6).

## Auto-scaling

Scale the Wooden Sanguine's damage by itself, so players don't have to balance it by hand. The
Wooden Sanguine can't be tempered, so the auto scale stands in for tempering.

- **Reference weapon:** the scale makes the Wooden Sanguine match a reference weapon's power. The
  reference can be chosen in Mods Menu, with a **Default** option (the default Sanguine).
- **Ceiling tied to progress:** so an overtuned late-game weapon can't break the game, the scale is
  capped. The cap rises one step for each Sanguine weapon tempered, and is removed once the default
  Sanguine is tempered to Infernal Rouge. A read-only Mods Menu row shows the current cap and why.
  The cap can be turned off.
- **First, a read-only probe:** what the weapon power includes (tempering level, quality), where the
  tempered state and the per-level values are stored, which weapons count as Sanguine weapons, and
  whether Mods Menu choices can be filled once the game data is ready.

Potential future reference, for where the tempering data lives (learning only, no code copied):
[Infernal Rouge Unbound](https://www.nexusmods.com/phantombladezero/mods/1009).

## Name and inventory picture

Rename the weapon "Prologue Sanguine" and show the Sanguine picture in the inventory. Both live in
the item table (`PBZItemDataStruct`: `ItemName`, `ItemIcon`, `HighPrecisionTexture`), not in the
weapon config. Live edits to that table are untested, so this starts with a read-only probe. The name
would be fixed English text in every language.

## Known limits

- Turning the mod on or off during play needs a save reload. The game grants a weapon's abilities
  when it's put in a slot, and moving weapons between slots from the mod broke the ability mapping
  (Stage 2 round 3).
- `GA_Hun_HeiMoShang_Reborn` is still part of the moveset (an active move, not the passive).
- Sounds are the Wooden Sanguine's (not checked yet, see Sounds above).

## Testing tip

Measure damage with [Damage Lab](https://www.nexusmods.com/phantombladezero/mods/548)'s training
dummy: F4 clears the numbers, F7 summons the dummy (again after each save reload). Turn its Combat
mode (Insert) off, keep the same accessories and the same attack string, and write down the round's
total. At x1 the reference string did 400, at x0.75 it did 300.
