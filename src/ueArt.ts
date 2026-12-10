// Weapon Art probe (v1.2.0 Stage 1): reads a weapon config's input bindings (Weapon Combos) and the
// tags of its abilities from the real game. Read-only: nothing here writes to a game object.
//
// Struct elements of a container are views into its memory (see ueGame.ts), so everything is copied
// into plain strings and numbers right away, and no container is ever changed.

import { SGameAIFunctionLibrary } from 'ue';
import type * as UE from 'ue';
import { ArtAbility, ArtBindingData, ArtBindingItem, ArtInput, ArtSnapshot, ArtTrigger } from './game';
import { describeError } from './logger';

/** Config lists whose abilities are read (their tags are needed to see which ability a trigger starts). */
export const ART_ABILITY_LISTS = [
    'Equip Abilities',
    'Owning Abilities',
    'Equip Passive Abilities',
    'Owning Passive Abilities',
    'Change Weapon Abilities',
] as const;

interface AnyArray {
    Num(): number;
    Get(i: number): unknown;
}
interface AnyMap {
    GetMaxIndex(): number;
    IsValidIndex(i: number): boolean;
    GetKey(i: number): unknown;
    Get(key: unknown): unknown;
}
type AnyRecord = Record<string, unknown>;
type Named = { GetName(): string };

function nameOf(value: unknown): string | null {
    return value && typeof (value as Named).GetName === 'function' ? (value as Named).GetName() : null;
}

/** Tag names of a GameplayTagContainer ([] when it is missing). */
export function tagsOf(container: unknown): string[] {
    const array = (container as { GameplayTags?: AnyArray } | null | undefined)?.GameplayTags;
    if (!array) return [];
    const tags: string[] = [];
    for (let i = 0; i < array.Num(); i++) tags.push((array.Get(i) as { TagName?: string } | null)?.TagName ?? '<null>');
    return tags;
}

function arrayItems(value: unknown): unknown[] {
    const array = value as AnyArray | null | undefined;
    if (!array) return [];
    const items: unknown[] = [];
    for (let i = 0; i < array.Num(); i++) items.push(array.Get(i));
    return items;
}

function readTrigger(raw: unknown): ArtTrigger {
    const t = (raw ?? {}) as AnyRecord;
    return {
        description: typeof t.Description === 'string' ? t.Description : '',
        triggerTag: (t.TriggerTag as { TagName?: string } | null)?.TagName ?? '<null>',
        debugAbility: nameOf(t.DebugAbility),
        required: tagsOf(t.RequiredTags),
        ignored: tagsOf(t.IgnoredTags),
    };
}

function readBindingData(raw: unknown): ArtBindingData {
    const d = (raw ?? {}) as AnyRecord;
    return {
        actions: arrayItems(d.Actions).map(readTrigger),
        combos: arrayItems(d.Combos).map(readTrigger),
        interruptLower: arrayItems(d.InterruptLower).map(readTrigger),
    };
}

function readBindingItem(raw: unknown): ArtBindingItem {
    const item = (raw ?? {}) as AnyRecord;
    const conditions: [string, ArtBindingData][] = [];
    const map = item.TagConditionData as AnyMap | null | undefined;
    if (map) {
        for (let i = 0; i < map.GetMaxIndex(); i++) {
            if (!map.IsValidIndex(i)) continue;
            const tag = map.GetKey(i);
            conditions.push([(tag as { TagName?: string } | null)?.TagName ?? '<null>', readBindingData(map.Get(tag))]);
        }
    }
    return {
        priority: typeof item.ActionPriority === 'number' ? item.ActionPriority : 0,
        description: typeof item.Description === 'string' ? item.Description : '',
        normal: readBindingData(item.NormalData),
        conditions,
    };
}

export function readInputs(config: UE.Object): ArtInput[] {
    const map = (config as unknown as AnyRecord)['Weapon Combos'] as AnyMap | null | undefined;
    if (!map) throw new Error('Weapon Combos: property not found');
    const inputs: ArtInput[] = [];
    for (let i = 0; i < map.GetMaxIndex(); i++) {
        if (!map.IsValidIndex(i)) continue;
        const key = map.GetKey(i);
        const input: ArtInput = { input: nameOf(key) ?? '<null>', binding: '<null>', items: [] };
        try {
            const binding = map.Get(key);
            input.binding = nameOf(binding) ?? '<null>';
            if (binding) input.items = arrayItems((binding as AnyRecord).Bindings).map(readBindingItem);
        } catch (error) {
            input.error = describeError(error);
        }
        inputs.push(input);
    }
    return inputs;
}

export function readAbility(cls: unknown, list: string): ArtAbility {
    const raw = nameOf(cls) ?? '<null>';
    const ability: ArtAbility = {
        name: raw.endsWith('_C') ? raw.slice(0, -2) : raw,
        list,
        abilityTags: [],
        required: [],
        blocked: [],
        owned: [],
        cost: null,
        cooldown: null,
    };
    try {
        const cdo = SGameAIFunctionLibrary.GetClassDefaultObject(cls as UE.Class) as unknown as AnyRecord | null | undefined;
        if (!cdo) throw new Error('no class default object');
        ability.abilityTags = tagsOf(cdo.AbilityTags);
        ability.required = tagsOf(cdo.ActivationRequiredTags);
        ability.blocked = tagsOf(cdo.ActivationBlockedTags);
        ability.owned = tagsOf(cdo.ActivationOwnedTags);
        ability.cost = nameOf(cdo.CostGameplayEffectClass);
        ability.cooldown = nameOf(cdo.CooldownGameplayEffectClass);
    } catch (error) {
        ability.error = describeError(error);
    }
    return ability;
}

export function readArtConfig(config: UE.Object, path: string): ArtSnapshot {
    const raw = config as unknown as AnyRecord;
    const snapshot: ArtSnapshot = { path, equipTags: [], inputs: [], abilities: [], errors: [] };
    try {
        snapshot.equipTags = tagsOf(raw['Weapon Equip Tags']);
    } catch (error) {
        snapshot.errors.push(`Weapon Equip Tags: ${describeError(error)}`);
    }
    try {
        snapshot.inputs = readInputs(config);
    } catch (error) {
        snapshot.errors.push(describeError(error));
    }
    for (const list of ART_ABILITY_LISTS) {
        try {
            const array = raw[list] as AnyArray | null | undefined;
            if (!array) {
                snapshot.errors.push(`${list}: property not found`);
                continue;
            }
            for (const cls of arrayItems(array)) snapshot.abilities.push(readAbility(cls, list));
        } catch (error) {
            snapshot.errors.push(`${list}: ${describeError(error)}`);
        }
    }
    return snapshot;
}
