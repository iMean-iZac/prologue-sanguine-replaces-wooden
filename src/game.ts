// The contract between the mod's logic and the game.
//
// Everything that touches Unreal objects lives behind GameAdapter (implemented in ueGame.ts).
// The logic in probe.ts only sees the plain data below, so it can be unit tested with a fake.

/** The weapon config lists the probe reads, using the config asset's own property names. */
export const CONFIG_LISTS = [
    'Owning Abilities',
    'Equip Abilities',
    'Owning Passive Abilities',
    'Equip Passive Abilities',
    'Change Weapon Abilities',
    'Linked Anim Layers',
] as const;

export type ConfigListName = (typeof CONFIG_LISTS)[number];

/** A read-only copy of one weapon config's moveset data. */
export interface ConfigSnapshot {
    /** Full object path, e.g. "/PBZCombatAsset/.../DA_Weapon_X.DA_Weapon_X". */
    path: string;
    className: string;
    /** Class names in each list. A list is missing when it couldn't be read (see errors). */
    lists: Partial<Record<ConfigListName, string[]>>;
    changeArmedAbility: string | null;
    /** One message per field that could not be read. */
    errors: string[];
}

export interface SlotState {
    /** Gameplay tag of the slot, e.g. "Weapon.Slot.Main". */
    slot: string;
    /** Index of the weapon in hand for this slot, -1 if none. */
    currentIndex: number;
    /** Config path of each weapon in the slot ("" when empty). */
    weaponPaths: string[];
}

export interface BackpackState {
    currentWeaponId: string;
    currentIndex: number;
    mainWeapons: string[];
}

export type PlayerStatus = 'ok' | 'no-game-instance' | 'no-pawn' | 'no-weapons-component';

export interface PlayerState {
    status: PlayerStatus;
    /** Current map name, "" when unknown. */
    map: string;
    /** Inventory view of the weapons, null when it couldn't be read. */
    backpack: BackpackState | null;
    slots: SlotState[];
    /** Abilities CharacterWeaponsComponent has granted for weapons (WeaponAbilities), -1 if unknown. */
    grantedWeaponAbilities: number;
    /** Granted weapon abilities per moveset family, e.g. "HeiMoShang=27, Tang=33" ("" if unknown). */
    grantedFamilies: string;
}

/** One asset found in the asset registry. */
export interface AssetRef {
    path: string;
    name: string;
    className: string;
}

export interface GameAdapter {
    /** Reads the player's weapon state. Never throws for "not in game yet"; uses status instead. */
    readPlayer(): PlayerState;
    /** Reads the config of the weapon in hand for a slot from the last readPlayer() call. */
    readHeldConfig(slot: string): ConfigSnapshot | null;
    /** True once the asset registry exists and has finished its initial scan. */
    isRegistryReady(): boolean;
    /** Lists weapon config assets known to the asset registry. Doesn't load them. */
    findWeaponConfigAssets(): AssetRef[];
    /** Loads one config asset found by findWeaponConfigAssets() and reads it. */
    loadConfig(asset: AssetRef): ConfigSnapshot | null;
}

/** Config fields copied by the moveset swap (Stage 2, trimmed in Stage 4). */
export const SWAP_FIELDS = [
    // Ability lists: the attacks themselves (Stage 1 showed they are in Equip Abilities).
    'Owning Abilities',
    'Equip Abilities',
    'Owning Passive Abilities',
    'Change Weapon Abilities',
    // Single class: the draw / arm ability.
    'Change Armed Ability',
    // Maps: which input triggers which ability, and the hit reaction types.
    'Weapon Combos',
    'Attack Type Mapping',
] as const;
// Not copied since Stage 4 (the Wooden Sanguine keeps its own):
// - Weapon Attack Multipliers and ...Normalized: damage per damage type. The Prologue's are 1.62
//   physical / 1.2 anger, the default Sanguine's 1.0 / 1.0, the Wooden Sanguine's own 0.8 / 0.8
//   (Stage 4 probe). I chose the wooden values so it stays a starter weapon.
// - Equip Passive Abilities: the Prologue's GA_HeiMoShang_RebornPassive (Infernal Red passive).

/**
 * Config fields copied by the look swap (Stage 3): weapon actor class, scabbard mesh and sockets
 * (Display Data), and the swing trail effects (Trails, added after round 1 showed a wooden trail).
 */
export const LOOK_FIELDS = ['Display Data', 'Trails'] as const;
// Never copied: Sounds, tags, effects, deflect data and Linked Anim Layers (empty on every
// config in Stage 1). The item name and inventory picture are not in the config (Stage 4).

/**
 * Config fields copied by the Reborn passive test (v1.2.0 stage 1 round 2): the Prologue's
 * GA_HeiMoShang_RebornPassive, to see whether it brings Infernal Rouge's buff and recast. Test only,
 * off by default.
 */
export const PASSIVE_FIELDS = ['Equip Passive Abilities'] as const;

export type ConfigField = (typeof SWAP_FIELDS)[number] | (typeof LOOK_FIELDS)[number] | (typeof PASSIVE_FIELDS)[number];

/** What a swap copies: the moves (Stage 2), the look (Stage 3) or the passives (test). Each has its own original copy. */
export type SwapPart = 'moveset' | 'look' | 'passive';

export const PART_FIELDS: Record<SwapPart, readonly ConfigField[]> = {
    moveset: SWAP_FIELDS,
    look: LOOK_FIELDS,
    passive: PASSIVE_FIELDS,
};

export interface FieldCopyResult {
    copied: ConfigField[];
    /** One "field: reason" message per field that could not be copied. */
    failed: string[];
}

// How the game grants weapon abilities (found in Stage 2 test rounds 2 and 3):
// - abilities come from the config when the weapon is put in a slot: on pickup or when a save loads;
// - drawing or switching weapons does not re-read the config;
// - taking a weapon out of its slot and back (SetSlotWeapon) mixes up which weapon gets which
//   abilities (round 3: the default Sanguine got the HeiMoShang moves), so the mod never does it.
// So a config change reaches a weapon the player already has only after the save is reloaded.

/** Edits weapon config assets in memory. Nothing is written to disk. */
export interface SwapEditor {
    /** Finds a weapon config by asset name (e.g. "Weapon_Hun_WoodenSword"), loads it, returns its path. */
    loadWeaponConfig(name: string): string | null;
    /**
     * Short identity of one part of a config. moveset: Equip Abilities and Change Armed Ability.
     * look: each Display Data entry's weapon class, scabbard mesh and sockets, and each trail's effect.
     */
    fingerprint(path: string, part: SwapPart): string;
    /** One-line description for the log, e.g. "equip abilities=44" or "display=BP_X_C (scabbard SK_Y)". */
    summary(path: string, part: SwapPart): string;
    /**
     * Keeps a safe copy of the part's fields so they can be restored. Only the first call counts.
     * Throws if no safe copy can be made (nothing is changed then).
     */
    saveOriginal(path: string, part: SwapPart): void;
    hasOriginal(path: string, part: SwapPart): boolean;
    /** Copies the part's fields from one loaded config to another. */
    copyFields(fromPath: string, toPath: string, part: SwapPart): FieldCopyResult;
    /** Writes back the copy kept by saveOriginal(). */
    restoreOriginal(path: string, part: SwapPart): FieldCopyResult;
    /** True if a weapon using this config is in one of the player's slots (its abilities are granted). */
    isInSlot(path: string): boolean;
}

/** Damage-related numbers of one weapon config (Stage 4 probe). */
export interface DamageSnapshot {
    path: string;
    /** Weapon Attack Multipliers as [attack type tag, value]. */
    multipliers: [string, number][];
    /** Weapon Attack Multipliers Normalized as [attack type tag, value]. */
    normalized: [string, number][];
    /** Attack Type Mapping as [from tag, to tag]. */
    attackTypes: [string, string][];
    quality: number | null;
    shachiQuality: number | null;
    /** GetWeaponPower for the player's pawn; null when there is no pawn or the call failed. */
    power: { power: number; shachi: number } | null;
    /** One message per value that could not be read. */
    errors: string[];
}

/** Reads damage numbers. Never edits anything. */
export interface DamageReader {
    /** Reads a config found by SwapEditor.loadWeaponConfig(). Power is read only when withPower. */
    readDamage(path: string, withPower: boolean): DamageSnapshot;
    /** Current map name when the player's pawn exists, else null. */
    pawnMap(): string | null;
}

/** The two damage multiplier maps of a weapon config (v1.1.0 menu stage 3: damage scale). */
export const MULTIPLIER_FIELDS = ['Weapon Attack Multipliers', 'Weapon Attack Multipliers Normalized'] as const;

export type MultiplierField = (typeof MULTIPLIER_FIELDS)[number];

/** Each multiplier map as [attack type tag, value], in the map's own order. */
export type MultiplierValues = Record<MultiplierField, [string, number][]>;

/** Changes the damage multipliers of a loaded weapon config, in memory only. */
export interface DamageEditor {
    /** Reads both multiplier maps. Throws when a map can't be read. */
    readMultipliers(path: string): MultiplierValues;
    /**
     * Sets the value of each tag listed in values; tags not listed keep theirs and no tag is added.
     * Returns one message per field that could not be written.
     */
    writeMultipliers(path: string, values: MultiplierValues): string[];
}

// ---- Weapon Art probe (v1.2.0 Stage 1, read-only) ----

/** One ability trigger inside an input binding (SGameInputSystem ActionAbilityTriggerData). */
export interface ArtTrigger {
    description: string;
    /** Ability tag the input tries to activate. */
    triggerTag: string;
    /** Ability class the binding names for debugging, if any. */
    debugAbility: string | null;
    /** Tags the player must have for this trigger to be used. */
    required: string[];
    /** Tags that make the input skip this trigger. */
    ignored: string[];
}

/** The three trigger lists of one binding state. */
export interface ArtBindingData {
    actions: ArtTrigger[];
    combos: ArtTrigger[];
    interruptLower: ArtTrigger[];
}

/** One entry of an InputActionBinding: the normal triggers, and other triggers while a tag is on. */
export interface ArtBindingItem {
    priority: number;
    description: string;
    normal: ArtBindingData;
    conditions: [string, ArtBindingData][];
}

/** One Weapon Combos entry: an input action and the binding asset it uses. */
export interface ArtInput {
    input: string;
    binding: string;
    items: ArtBindingItem[];
    /** Set when the binding could not be read. */
    error?: string;
}

/** Tags and costs of one ability class, read from its class default object. */
export interface ArtAbility {
    name: string;
    /** Config list it came from, e.g. "Equip Abilities". */
    list: string;
    abilityTags: string[];
    required: string[];
    blocked: string[];
    /** Tags the ability gives the player while it runs. */
    owned: string[];
    cost: string | null;
    cooldown: string | null;
    /** Set when the class default object could not be read. */
    error?: string;
}

export interface ArtSnapshot {
    path: string;
    equipTags: string[];
    inputs: ArtInput[];
    abilities: ArtAbility[];
    /** One message per part that could not be read. */
    errors: string[];
}

/** Reads the input bindings and ability tags of a weapon config. Never edits anything. */
export interface ArtReader {
    /** Reads a config found by SwapEditor.loadWeaponConfig(). */
    readArt(path: string): ArtSnapshot;
    /** Loads one config found by GameAdapter.findWeaponConfigAssets() (without keeping it loaded) and reads it. */
    readArtAsset(asset: AssetRef): ArtSnapshot | null;
}
