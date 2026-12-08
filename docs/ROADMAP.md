# Roadmap

v1.0.0 does what the mod is for: the Wooden Sanguine fights and looks like the Prologue Sanguine,
tuned as a starter weapon. Everything below is optional and planned for later versions. Each item is
a stage: plan and pass criteria first, unit tests and logging, in-game test cases in
`docs/testing/e2e-test-cases.md`, and one squash commit.

## Sounds (patch)

Not checked for v1.0. If the Wooden Sanguine's own sounds don't fit the Prologue moves, copy the
Prologue Sanguine's `Sounds` field with the look, the same way as the trail. It would be a small
patch release (1.0.1).

## Weapon Art

Give the Wooden Sanguine its own Weapon Art so it doesn't share Infernal Red's. The Art is most likely
`GA_Hun_HeiMoShang_C1` in Equip Abilities, possibly with `GA_Hun_HeiMoShang_SWT` (switch technique),
plus its Weapon Combos binding. Steps: I pick a one-hand weapon whose Art fits, a read-only probe
confirms which abilities make up an Art, then the swap replaces only those entries.

## Mod Menu live settings

Edit values in game instead of in code, starting with the damage multiplier (now the Wooden
Sanguine's own 0.8). It could also turn the look and the moveset on or off separately, and revert
without a save reload if the game allows it.

## Damage scale

If 0.8 still feels strong (the Prologue moves hit more often and faster), add one scale on top of
the wooden values, for example 0.75. This would probably come with the Mod Menu.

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
