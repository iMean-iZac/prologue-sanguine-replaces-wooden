// GameAdapter backed by the real game (Unreal Engine through PuerTS).
//
// This file and ueArt.ts are the only ones that call game APIs. Every call here comes from the SDK's generated
// types, which are not proof a call works at runtime, so each read is guarded and failures are
// reported as data (status values, errors[]) instead of exceptions where possible.

// Value imports must be named imports. `import * as UE from 'ue'` compiles to
// `__importStar(require('ue'))`, which copies only existing properties and loses PuerTS's lazily
// resolved classes, so every UE.X was undefined in game (Stage 1 test round 2).
import {
    AssetData,
    AssetRegistryHelpers,
    CharacterWeaponsComponent,
    GameplayStatics,
    KismetSystemLibrary,
    NewArray,
    PBZ_WeaponConfigBase,
    PBZBackPackSubsystem,
    SGameAIFunctionLibrary,
    SubsystemBlueprintLibrary,
} from 'ue';
import type * as UE from 'ue';
import { argv, $ref, $unref } from 'puerts';
import {
    ArtReader,
    ArtSnapshot,
    AssetRef,
    BackpackState,
    CONFIG_LISTS,
    ConfigField,
    ConfigSnapshot,
    DamageReader,
    DamageEditor,
    DamageSnapshot,
    MULTIPLIER_FIELDS,
    MultiplierValues,
    FieldCopyResult,
    GameAdapter,
    PlayerState,
    SlotState,
    PART_FIELDS,
    SwapEditor,
    SwapPart,
} from './game';
import { describeError } from './logger';
import { readArtConfig } from './ueArt';
import { shortName, summarizeFamilies } from './names';

type MainWeaponConfig = UE.ReflectedTypes['/PBZCombatAsset/Prototypes/Config/PBZ_MainWeaponConfig.PBZ_MainWeaponConfig_C'];

/** Asset registry folders searched for weapon configs. */
export const CONFIG_SEARCH_ROOTS = ['/PBZCombatAsset/ActorData/Players', '/PBZCombatAsset/Prototypes'];

/** Asset class names treated as weapon configs. */
export const CONFIG_CLASS_PATTERN = /WeaponConfig/i;

/** "/Pkg/Path/Name.Name" from an object and its package (its outer). */
export function objectPath(object: UE.Object): string {
    const outer = object.GetOuter();
    return outer ? `${outer.GetName()}.${object.GetName()}` : object.GetName();
}

function className(cls: UE.Class | null | undefined): string {
    return cls ? cls.GetName() : '<null>';
}

export function snapshotConfig(config: UE.Object): ConfigSnapshot {
    const typed = config as unknown as MainWeaponConfig;
    const snapshot: ConfigSnapshot = {
        path: objectPath(config),
        className: config.GetClass().GetName(),
        lists: {},
        changeArmedAbility: null,
        errors: [],
    };
    for (const listName of CONFIG_LISTS) {
        try {
            const array = typed[listName];
            if (!array) {
                snapshot.errors.push(`${listName}: property not found`);
                continue;
            }
            const names: string[] = [];
            for (let i = 0; i < array.Num(); i++) names.push(className(array.Get(i)));
            snapshot.lists[listName] = names;
        } catch (error) {
            snapshot.errors.push(`${listName}: ${describeError(error)}`);
        }
    }
    try {
        const ability = typed['Change Armed Ability'];
        snapshot.changeArmedAbility = ability ? ability.GetName() : null;
    } catch (error) {
        snapshot.errors.push(`Change Armed Ability: ${describeError(error)}`);
    }
    return snapshot;
}

/** How a swap field is stored on the config, which decides how it is copied. */
const FIELD_KINDS: Record<ConfigField, 'array' | 'class' | 'map'> = {
    'Owning Abilities': 'array',
    'Equip Abilities': 'array',
    'Owning Passive Abilities': 'array',
    'Change Weapon Abilities': 'array',
    'Change Armed Ability': 'class',
    'Weapon Combos': 'map',
    'Attack Type Mapping': 'map',
    'Display Data': 'array',
    Trails: 'map',
    'Equip Passive Abilities': 'array',
};

/**
 * JS view of one field's value. Careful: PuerTS hands out struct elements of a container by pointer
 * into the container's memory, not as copies. Once the container is emptied or rewritten, those
 * views point at freed memory (Stage 3 round 2: the restored Display Data made the weapon
 * invisible). So a FieldValue is only safe to use while its source container is left untouched;
 * originals are kept in a duplicate of the config instead (see OriginalCopy).
 */
type FieldValue =
    | { kind: 'array'; items: unknown[] }
    | { kind: 'class'; value: unknown }
    | { kind: 'map'; entries: [unknown, unknown][] };

type FieldValues = Partial<Record<ConfigField, FieldValue>>;

// Loose views of native containers, used to copy any field generically.
interface AnyArray {
    Num(): number;
    Get(i: number): unknown;
    Add(...values: unknown[]): void;
    Empty(): void;
}
interface AnyMap {
    GetMaxIndex(): number;
    IsValidIndex(i: number): boolean;
    GetKey(i: number): unknown;
    Get(key: unknown): unknown;
    Add(key: unknown, value: unknown): void;
    Empty(): void;
}
type AnyConfig = Record<string, unknown>;

/** The valid [key, value] pairs of a native map. */
function mapEntries(map: AnyMap): [unknown, unknown][] {
    const entries: [unknown, unknown][] = [];
    for (let i = 0; i < map.GetMaxIndex(); i++) {
        if (!map.IsValidIndex(i)) continue;
        const key = map.GetKey(i);
        entries.push([key, map.Get(key)]);
    }
    return entries;
}

/** A GameplayTag's name, or "<null>". */
function tagNameOf(tag: unknown): string {
    return (tag as { TagName?: string } | null)?.TagName ?? '<null>';
}

export function readField(config: UE.Object, field: ConfigField): FieldValue {
    const raw = (config as unknown as AnyConfig)[field];
    const kind = FIELD_KINDS[field];
    if (kind === 'class') return { kind, value: raw ?? null };
    if (raw === undefined || raw === null) throw new Error('property not found');
    if (kind === 'array') {
        const array = raw as AnyArray;
        const items: unknown[] = [];
        for (let i = 0; i < array.Num(); i++) items.push(array.Get(i));
        return { kind, items };
    }
    const map = raw as AnyMap;
    const entries: [unknown, unknown][] = [];
    for (let i = 0; i < map.GetMaxIndex(); i++) {
        if (!map.IsValidIndex(i)) continue;
        const key = map.GetKey(i);
        entries.push([key, map.Get(key)]);
    }
    return { kind, entries };
}

export function writeField(config: UE.Object, field: ConfigField, value: FieldValue): void {
    const target = config as unknown as AnyConfig;
    if (value.kind === 'class') {
        target[field] = value.value;
        return;
    }
    const raw = target[field];
    if (raw === undefined || raw === null) throw new Error('property not found');
    if (value.kind === 'array') {
        const array = raw as AnyArray;
        array.Empty();
        for (const item of value.items) array.Add(item);
        return;
    }
    const map = raw as AnyMap;
    map.Empty();
    for (const [key, item] of value.entries) map.Add(key, item);
}

function readFields(config: UE.Object, fields: readonly ConfigField[]): { values: FieldValues; failed: string[] } {
    const values: FieldValues = {};
    const failed: string[] = [];
    for (const field of fields) {
        try {
            values[field] = readField(config, field);
        } catch (error) {
            failed.push(`${field}: ${describeError(error)}`);
        }
    }
    return { values, failed };
}

function writeFields(
    config: UE.Object,
    fields: readonly ConfigField[],
    values: FieldValues,
    alreadyFailed: string[],
): FieldCopyResult {
    const result: FieldCopyResult = { copied: [], failed: [...alreadyFailed] };
    for (const field of fields) {
        const value = values[field];
        if (!value) continue;
        try {
            writeField(config, field, value);
            result.copied.push(field);
        } catch (error) {
            result.failed.push(`${field}: ${describeError(error)}`);
        }
    }
    return result;
}

type DisplayEntry = UE.WeaponDisplayData;

/** Each Display Data entry as "WeaponClass (scabbard Mesh) [unarmed/armed/scabbard sockets]". */
export function describeDisplay(config: UE.Object): string[] {
    const raw = (config as unknown as AnyConfig)['Display Data'] as AnyArray | undefined | null;
    if (!raw) throw new Error('Display Data: property not found');
    const entries: string[] = [];
    for (let i = 0; i < raw.Num(); i++) {
        const entry = raw.Get(i) as DisplayEntry;
        const scabbard = entry.ScabbardMesh ? entry.ScabbardMesh.GetName() : 'none';
        entries.push(
            `${className(entry.WeaponClass)} (scabbard ${scabbard}) [${entry.UnarmedSocket}/${entry.ArmedSocket}/${entry.ScabbardSocket}]`,
        );
    }
    return entries;
}

/** Each trail as "Tag=NiagaraSystem", e.g. "Weapon.Trail.Main=NS_Trail_Sanguine". */
export function describeTrails(config: UE.Object): string[] {
    const raw = (config as unknown as AnyConfig)['Trails'] as AnyMap | undefined | null;
    if (!raw) throw new Error('Trails: property not found');
    const trails: string[] = [];
    for (let i = 0; i < raw.GetMaxIndex(); i++) {
        if (!raw.IsValidIndex(i)) continue;
        const tag = raw.GetKey(i) as { TagName?: string } | null;
        const data = raw.Get(tag) as Record<string, unknown> | null;
        // Blueprint struct fields carry a generated suffix, e.g. "Particle_18_D6348F8E...".
        const particleKey = data ? Object.keys(data).find((k) => k.startsWith('Particle_')) : undefined;
        const particle = particleKey ? (data![particleKey] as UE.Object | null) : null;
        trails.push(`${tag?.TagName ?? '<null>'}=${particle ? particle.GetName() : 'none'}`);
    }
    return trails;
}

/**
 * How an original is kept. holder: a duplicate config object that is never edited, so reading from
 * it is always safe. values: JS views of the fields (only used for the moveset when duplicating
 * fails; its fields are classes, objects and tags, which Stage 2 restored fine).
 */
type OriginalCopy = { holder: UE.Object } | { values: FieldValues };

function fingerprintOf(config: UE.Object, part: SwapPart): string {
    if (part === 'look') return JSON.stringify([describeDisplay(config), describeTrails(config)]);
    const snapshot = snapshotConfig(config);
    if (part === 'passive') return JSON.stringify(snapshot.lists['Equip Passive Abilities'] ?? null);
    return JSON.stringify([snapshot.lists['Equip Abilities'] ?? null, snapshot.changeArmedAbility]);
}

function originalKey(path: string, part: SwapPart): string {
    return `${part}:${path}`;
}

interface SlotWeapon {
    config: UE.Object;
    tag: UE.GameplayTag;
    index: number;
    current: boolean;
}

export class UeGameAdapter implements GameAdapter, SwapEditor, DamageReader, DamageEditor, ArtReader {
    /** Every weapon in a slot from the last readPlayer(). */
    private slotWeapons: SlotWeapon[] = [];
    /** Weapons component from the last readPlayer(). */
    private component: UE.CharacterWeaponsComponent | null = null;
    /** Registry entries from the last findWeaponConfigAssets(), by path. */
    private assetData = new Map<string, UE.AssetData>();
    /** Original field values, by part and config path. */
    private originals = new Map<string, OriginalCopy>();
    /** Untouched duplicate of each target config, made before the first change, by config path. */
    private holders = new Map<string, UE.Object>();
    /** Swap configs kept referenced from JS so they aren't unloaded and reloaded every tick. */
    private pinned = new Map<string, UE.Object>();

    readPlayer(): PlayerState {
        this.slotWeapons = [];
        this.component = null;
        const empty = { backpack: null, slots: [], grantedWeaponAbilities: -1, grantedFamilies: '' };
        const gameInstance = argv.getByName('GameInstance');
        if (!gameInstance) return { status: 'no-game-instance', map: '', ...empty };

        const map = GameplayStatics.GetCurrentLevelName(gameInstance, true);
        const pawn = GameplayStatics.GetPlayerPawn(gameInstance, 0);
        if (!pawn || !KismetSystemLibrary.IsValid(pawn)) return { status: 'no-pawn', map, ...empty };

        const component = pawn.GetComponentByClass(CharacterWeaponsComponent.StaticClass()) as
            | UE.CharacterWeaponsComponent
            | null
            | undefined;
        if (!component) return { status: 'no-weapons-component', map, ...empty, backpack: this.readBackpack(pawn) };
        this.component = component;

        const slots: SlotState[] = [];
        const runtime = component.RuntimeWeaponData;
        for (let i = 0; i < runtime.GetMaxIndex(); i++) {
            if (!runtime.IsValidIndex(i)) continue;
            const tag = runtime.GetKey(i);
            const slotData = runtime.Get(tag);
            const weaponPaths: string[] = [];
            const configs: (UE.Object | null)[] = [];
            const weapons = slotData ? slotData.Weapons : undefined;
            for (let j = 0; weapons && j < weapons.Num(); j++) {
                const config = weapons.Get(j).WeaponConfig as unknown as UE.Object | null | undefined;
                configs.push(config ?? null);
                weaponPaths.push(config ? objectPath(config) : '');
            }
            const currentIndex = component.GetCurrentWeaponIndex(tag, false);
            configs.forEach((config, index) => {
                if (config) this.slotWeapons.push({ config, tag, index, current: index === currentIndex });
            });
            slots.push({ slot: tag.TagName, currentIndex, weaponPaths });
        }
        return {
            status: 'ok',
            map,
            backpack: this.readBackpack(pawn),
            slots,
            ...this.readGranted(component),
        };
    }

    readHeldConfig(slot: string): ConfigSnapshot | null {
        const weapon = this.slotWeapons.find((w) => w.current && w.tag.TagName === slot);
        return weapon ? snapshotConfig(weapon.config) : null;
    }

    isRegistryReady(): boolean {
        const registry = AssetRegistryHelpers.GetAssetRegistry();
        return !!registry && !registry.IsLoadingAssets();
    }

    findWeaponConfigAssets(): AssetRef[] {
        const registry = AssetRegistryHelpers.GetAssetRegistry();
        if (!registry) throw new Error('AssetRegistry unavailable');
        this.assetData.clear();
        const found: AssetRef[] = [];
        for (const root of CONFIG_SEARCH_ROOTS) {
            const out = $ref(NewArray<UE.AssetData>(AssetData));
            if (!registry.GetAssetsByPath(root, out, true, false)) continue;
            const assets = $unref(out);
            for (let i = 0; i < assets.Num(); i++) {
                const asset = assets.Get(i);
                const assetClass = asset.AssetClassPath.AssetName;
                if (!CONFIG_CLASS_PATTERN.test(assetClass)) continue;
                const path = `${asset.PackageName}.${asset.AssetName}`;
                if (this.assetData.has(path)) continue;
                this.assetData.set(path, asset);
                found.push({ path, name: asset.AssetName, className: assetClass });
            }
        }
        return found;
    }

    loadConfig(asset: AssetRef): ConfigSnapshot | null {
        const object = this.loadObject(asset.path);
        return object ? snapshotConfig(object) : null;
    }

    // ---- SwapEditor ----

    loadWeaponConfig(name: string): string | null {
        let path = this.findPathByName(name);
        if (!path) {
            this.findWeaponConfigAssets();
            path = this.findPathByName(name);
        }
        const object = path ? this.loadObject(path) : null;
        if (!path || !object) return null;
        this.pinned.set(path, object);
        return path;
    }

    fingerprint(path: string, part: SwapPart): string {
        return fingerprintOf(this.requireObject(path), part);
    }

    summary(path: string, part: SwapPart): string {
        const config = this.requireObject(path);
        if (part === 'look') {
            const entries = describeDisplay(config);
            const trails = describeTrails(config);
            return `display=${entries.length ? entries.join(', ') : 'none'}; trails=${trails.length ? trails.join(', ') : 'none'}`;
        }
        const snapshot = snapshotConfig(config);
        if (part === 'passive') {
            const passives = (snapshot.lists['Equip Passive Abilities'] ?? []).map(shortName);
            return `equip passives=[${passives.join(', ')}]`;
        }
        return `equip abilities=${snapshot.lists['Equip Abilities']?.length ?? 0}`;
    }

    saveOriginal(path: string, part: SwapPart): void {
        const key = originalKey(path, part);
        if (this.originals.has(key)) return;
        const config = this.requireObject(path);
        const holder = this.holderFor(path, config, part);
        if (holder) {
            this.originals.set(key, { holder });
            return;
        }
        if (part === 'look') {
            throw new Error(`could not keep a safe copy of the original look of ${config.GetName()} (DuplicateObject failed)`);
        }
        this.originals.set(key, { values: readFields(config, PART_FIELDS[part]).values });
    }

    hasOriginal(path: string, part: SwapPart): boolean {
        return this.originals.has(originalKey(path, part));
    }

    copyFields(fromPath: string, toPath: string, part: SwapPart): FieldCopyResult {
        const fields = PART_FIELDS[part];
        const source = readFields(this.requireObject(fromPath), fields);
        return writeFields(this.requireObject(toPath), fields, source.values, source.failed);
    }

    restoreOriginal(path: string, part: SwapPart): FieldCopyResult {
        const original = this.originals.get(originalKey(path, part));
        if (!original) return { copied: [], failed: ['all fields: no saved original'] };
        const fields = PART_FIELDS[part];
        if ('values' in original) return writeFields(this.requireObject(path), fields, original.values, []);
        const source = readFields(original.holder, fields);
        return writeFields(this.requireObject(path), fields, source.values, source.failed);
    }

    /**
     * An untouched duplicate of the config, made once per config before anything is changed, or null
     * if duplicating fails or the copy doesn't match. Parented to the GameInstance (transient).
     */
    private holderFor(path: string, config: UE.Object, part: SwapPart): UE.Object | null {
        let holder = this.holders.get(path);
        if (!holder) {
            try {
                const outer = argv.getByName('GameInstance') as UE.Object | undefined;
                holder = SGameAIFunctionLibrary.DuplicateObject(config, outer ?? null) ?? undefined;
            } catch {
                holder = undefined;
            }
            if (!holder) return null;
            this.holders.set(path, holder);
        }
        try {
            return fingerprintOf(holder, part) === fingerprintOf(config, part) ? holder : null;
        } catch {
            return null;
        }
    }

    isInSlot(path: string): boolean {
        return this.slotWeapons.some((w) => objectPath(w.config) === path);
    }

    // ---- ArtReader ----

    readArt(path: string): ArtSnapshot {
        return readArtConfig(this.requireObject(path), path);
    }

    readArtAsset(asset: AssetRef): ArtSnapshot | null {
        const object = this.loadObject(asset.path);
        return object ? readArtConfig(object, asset.path) : null;
    }

    // ---- DamageReader ----

    readDamage(path: string, withPower: boolean): DamageSnapshot {
        const config = this.requireObject(path);
        const snapshot: DamageSnapshot = {
            path,
            multipliers: [],
            normalized: [],
            attackTypes: [],
            quality: null,
            shachiQuality: null,
            power: null,
            errors: [],
        };
        const raw = config as unknown as AnyConfig;
        const tagName = (tag: unknown) => (tag as { TagName?: string } | null)?.TagName ?? '<null>';
        const readMap = <V>(field: string, value: (v: unknown) => V): [string, V][] => {
            try {
                const map = raw[field] as AnyMap | undefined | null;
                if (!map) throw new Error('property not found');
                const entries: [string, V][] = [];
                for (let i = 0; i < map.GetMaxIndex(); i++) {
                    if (!map.IsValidIndex(i)) continue;
                    const key = map.GetKey(i);
                    entries.push([tagName(key), value(map.Get(key))]);
                }
                return entries;
            } catch (error) {
                snapshot.errors.push(`${field}: ${describeError(error)}`);
                return [];
            }
        };
        snapshot.multipliers = readMap('Weapon Attack Multipliers', Number);
        snapshot.normalized = readMap('Weapon Attack Multipliers Normalized', Number);
        snapshot.attackTypes = readMap('Attack Type Mapping', tagName);
        for (const [field, key] of [
            ['QualityMultiplier', 'quality'],
            ['ShachiQualityMultiplier', 'shachiQuality'],
        ] as const) {
            const value = raw[field];
            if (typeof value === 'number') snapshot[key] = value;
            else snapshot.errors.push(`${field}: not a number (${String(value)})`);
        }
        if (withPower) {
            try {
                const gameInstance = argv.getByName('GameInstance');
                const pawn = gameInstance ? GameplayStatics.GetPlayerPawn(gameInstance, 0) : null;
                if (!pawn) throw new Error('no player pawn');
                const power = $ref(0);
                const shachi = $ref(0);
                PBZ_WeaponConfigBase.GetWeaponPower(config, pawn, power, shachi);
                snapshot.power = { power: $unref(power), shachi: $unref(shachi) };
            } catch (error) {
                snapshot.errors.push(`GetWeaponPower: ${describeError(error)}`);
            }
        }
        return snapshot;
    }

    // ---- DamageEditor ----

    readMultipliers(path: string): MultiplierValues {
        const raw = this.requireObject(path) as unknown as AnyConfig;
        const values = {} as MultiplierValues;
        for (const field of MULTIPLIER_FIELDS) {
            const map = raw[field] as AnyMap | undefined | null;
            if (!map) throw new Error(`${field}: property not found`);
            values[field] = mapEntries(map).map(([key, value]) => [tagNameOf(key), Number(value)]);
        }
        return values;
    }

    writeMultipliers(path: string, values: MultiplierValues): string[] {
        const raw = this.requireObject(path) as unknown as AnyConfig;
        const failed: string[] = [];
        for (const field of MULTIPLIER_FIELDS) {
            try {
                const map = raw[field] as AnyMap | undefined | null;
                if (!map) throw new Error('property not found');
                const wanted = new Map(values[field]);
                // Rebuilt like writeField(): the same keys in the same order, with the new values.
                const entries = mapEntries(map);
                map.Empty();
                for (const [key, value] of entries) {
                    const tag = tagNameOf(key);
                    map.Add(key, wanted.has(tag) ? wanted.get(tag) : value);
                }
            } catch (error) {
                failed.push(`${field}: ${describeError(error)}`);
            }
        }
        return failed;
    }

    pawnMap(): string | null {
        const gameInstance = argv.getByName('GameInstance');
        if (!gameInstance) return null;
        const pawn = GameplayStatics.GetPlayerPawn(gameInstance, 0);
        if (!pawn || !KismetSystemLibrary.IsValid(pawn)) return null;
        return GameplayStatics.GetCurrentLevelName(gameInstance, true);
    }

    // ---- helpers ----

    private findPathByName(name: string): string | null {
        for (const path of this.assetData.keys()) {
            if (path.endsWith(`/${name}.${name}`)) return path;
        }
        return null;
    }

    /** Loads (or gets the already loaded) object for a registry path found earlier. */
    private loadObject(path: string): UE.Object | null {
        const data = this.assetData.get(path);
        if (!data) return null;
        return AssetRegistryHelpers.GetAsset(data) ?? null;
    }

    private requireObject(path: string): UE.Object {
        const object = this.loadObject(path);
        if (!object) throw new Error(`config not loaded: ${path}`);
        return object;
    }

    private readGranted(component: UE.CharacterWeaponsComponent): { grantedWeaponAbilities: number; grantedFamilies: string } {
        try {
            const granted = component.WeaponAbilities;
            const names: string[] = [];
            for (let i = 0; i < granted.GetMaxIndex(); i++) {
                if (!granted.IsValidIndex(i)) continue;
                const cls = granted.GetKey(i);
                names.push(cls ? cls.GetName() : '<null>');
            }
            return { grantedWeaponAbilities: names.length, grantedFamilies: summarizeFamilies(names) };
        } catch {
            return { grantedWeaponAbilities: -1, grantedFamilies: '' };
        }
    }

    private readBackpack(context: UE.Object): BackpackState | null {
        try {
            const subsystem = SubsystemBlueprintLibrary.GetWorldSubsystem(context, PBZBackPackSubsystem.StaticClass()) as
                | UE.PBZBackPackSubsystem
                | null
                | undefined;
            if (!subsystem) return null;
            const mainWeapons: string[] = [];
            for (let i = 0; i < subsystem.MainWeapons.Num(); i++) mainWeapons.push(subsystem.MainWeapons.Get(i));
            return {
                currentWeaponId: subsystem.CurrentMainWeaponID,
                currentIndex: subsystem.CurrentWeaponIndex,
                mainWeapons,
            };
        } catch {
            return null;
        }
    }
}
