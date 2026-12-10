import { describe, expect, it } from 'vitest';
import { readAbility, readArtConfig, readInputs, tagsOf } from '../src/ueArt';
import { CONFIG_SEARCH_ROOTS, UeGameAdapter } from '../src/ueGame';
import { fakeAssetData, fakeClass, fakeObject, FakeTArray, FakeTMap, fakeTag } from './fakes';
import { fake, makeRegistry, resetFake } from './stubs/ue';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

const tags = (...names: string[]) => ({ GameplayTags: new FakeTArray(names.map(fakeTag)) });

function trigger(tag: string, extra: Record<string, unknown> = {}): Any {
    return { Description: '', TriggerTag: fakeTag(tag), DebugAbility: null, RequiredTags: tags(), IgnoredTags: tags(), ...extra };
}

function data(actions: Any[] = [], combos: Any[] = [], interrupt: Any[] = []): Any {
    return { Actions: new FakeTArray(actions), Combos: new FakeTArray(combos), InterruptLower: new FakeTArray(interrupt) };
}

function abilityClass(name: string, cdo: Any): Any {
    return { ...fakeClass(`${name}_C`), cdo };
}

function artConfig(): Any {
    const binding = fakeObject('IAB_Skill', '/B/IAB_Skill', 'InputActionBinding', {
        Bindings: new FakeTArray([
            {
                ActionPriority: 20,
                Description: 'art',
                NormalData: data([trigger('Ability.Art.Buff', { IgnoredTags: tags('State.Buff') })]),
                TagConditionData: new FakeTMap([null, [fakeTag('State.Buff'), data([trigger('Ability.Art.Recast', { DebugAbility: fakeClass('GA_Recast_C') })])]]),
            },
        ]),
    });
    return fakeObject('Weapon_X', '/W/Weapon_X', 'PBZ_MainWeaponConfig_C', {
        'Weapon Equip Tags': tags('Weapon.Sword'),
        'Weapon Combos': new FakeTMap([[fakeObject('IA_Skill'), binding], null, [fakeObject('IA_Empty'), null]]),
        'Equip Abilities': new FakeTArray([
            abilityClass('GA_Hun_X_C1', {
                AbilityTags: tags('Ability.Art.Buff'),
                ActivationRequiredTags: tags(),
                ActivationBlockedTags: tags('State.Buff'),
                ActivationOwnedTags: tags('State.Buff'),
                CostGameplayEffectClass: fakeClass('GE_Cost_C'),
                CooldownGameplayEffectClass: null,
            }),
            abilityClass('GA_Hun_X_Reborn', { AbilityTags: tags('Ability.Art.Recast'), ActivationRequiredTags: tags('State.Buff') }),
        ]),
        'Owning Abilities': new FakeTArray([]),
        'Equip Passive Abilities': new FakeTArray([abilityClass('GA_Passive', null)]),
        'Owning Passive Abilities': new FakeTArray([]),
        'Change Weapon Abilities': new FakeTArray([abilityClass('GA_Hun_X_SWT', 'throw')]),
    });
}

describe('tagsOf', () => {
    it('lists tag names and handles a missing container', () => {
        expect(tagsOf(tags('A', 'B'))).toEqual(['A', 'B']);
        expect(tagsOf(null)).toEqual([]);
        expect(tagsOf({ GameplayTags: new FakeTArray([null]) })).toEqual(['<null>']);
    });
});

describe('readInputs', () => {
    it('reads each binding item with its normal triggers and tag conditions, skipping removed entries', () => {
        const inputs = readInputs(artConfig());
        expect(inputs.map((i) => [i.input, i.binding])).toEqual([
            ['IA_Skill', 'IAB_Skill'],
            ['IA_Empty', '<null>'],
        ]);
        const item = inputs[0].items[0];
        expect(item.priority).toBe(20);
        expect(item.description).toBe('art');
        expect(item.normal.actions).toEqual([
            { description: '', triggerTag: 'Ability.Art.Buff', debugAbility: null, required: [], ignored: ['State.Buff'] },
        ]);
        expect(item.conditions[0][0]).toBe('State.Buff');
        expect(item.conditions[0][1].actions[0]).toMatchObject({ triggerTag: 'Ability.Art.Recast', debugAbility: 'GA_Recast_C' });
        expect(inputs[1].items).toEqual([]);
    });

    it('fills in defaults for odd binding items', () => {
        const binding = fakeObject('IAB', null, 'InputActionBinding', { Bindings: new FakeTArray([{ NormalData: { Actions: new FakeTArray([{}]) } }, null]) });
        const config = fakeObject('W', null, 'C', { 'Weapon Combos': new FakeTMap([[null, binding]]) });
        const [input] = readInputs(config as Any);
        expect(input.input).toBe('<null>');
        expect(input.items[0]).toEqual({
            priority: 0,
            description: '',
            normal: { actions: [{ description: '', triggerTag: '<null>', debugAbility: null, required: [], ignored: [] }], combos: [], interruptLower: [] },
            conditions: [],
        });
        expect(input.items[1].normal).toEqual({ actions: [], combos: [], interruptLower: [] });
    });

    it('records a binding that throws and keeps going', () => {
        const map = new FakeTMap<Any, Any>([[fakeObject('IA_Bad'), null]]);
        map.Get = () => {
            throw new Error('binding boom');
        };
        const [input] = readInputs(fakeObject('W', null, 'C', { 'Weapon Combos': map }) as Any);
        expect(input.error).toContain('binding boom');
    });

    it('throws when the config has no Weapon Combos', () => {
        expect(() => readInputs(fakeObject('W') as Any)).toThrow('Weapon Combos: property not found');
    });
});

describe('readAbility', () => {
    it('reads the tags, cost and cooldown from the class default object', () => {
        const [buff] = (artConfig()['Equip Abilities'] as FakeTArray<Any>).items;
        expect(readAbility(buff, 'Equip Abilities')).toEqual({
            name: 'GA_Hun_X_C1',
            list: 'Equip Abilities',
            abilityTags: ['Ability.Art.Buff'],
            required: [],
            blocked: ['State.Buff'],
            owned: ['State.Buff'],
            cost: 'GE_Cost_C',
            cooldown: null,
        });
    });

    it('reports a missing or throwing class default object', () => {
        expect(readAbility(abilityClass('GA_None', null), 'L').error).toContain('no class default object');
        expect(readAbility(abilityClass('GA_Bad', 'throw'), 'L').error).toContain('cdo boom');
        expect(readAbility(null, 'L').name).toBe('<null>');
    });
});

describe('readArtConfig', () => {
    it('reads equip tags, inputs and the abilities of every list', () => {
        const s = readArtConfig(artConfig(), '/W/Weapon_X.Weapon_X');
        expect(s.equipTags).toEqual(['Weapon.Sword']);
        expect(s.inputs).toHaveLength(2);
        expect(s.abilities.map((a) => [a.name, a.list])).toEqual([
            ['GA_Hun_X_C1', 'Equip Abilities'],
            ['GA_Hun_X_Reborn', 'Equip Abilities'],
            ['GA_Passive', 'Equip Passive Abilities'],
            ['GA_Hun_X_SWT', 'Change Weapon Abilities'],
        ]);
        expect(s.errors).toEqual([]);
    });

    it('reports missing parts instead of throwing', () => {
        const s = readArtConfig(fakeObject('W') as Any, 'W');
        expect(s.equipTags).toEqual([]);
        expect(s.errors).toContain('Error: Weapon Combos: property not found');
        expect(s.errors).toContain('Equip Abilities: property not found');
    });

    it('reports lists and tags that throw', () => {
        const config = fakeObject('W', null, 'C', {
            'Equip Abilities': {
                Num: () => {
                    throw new Error('list boom');
                },
            },
        });
        Object.defineProperty(config, 'Weapon Equip Tags', {
            get: () => {
                throw new Error('tags boom');
            },
        });
        const s = readArtConfig(config as Any, 'W');
        expect(s.errors.some((e) => e.startsWith('Weapon Equip Tags:') && e.includes('tags boom'))).toBe(true);
        expect(s.errors.some((e) => e.startsWith('Equip Abilities:') && e.includes('list boom'))).toBe(true);
    });
});

describe('UeGameAdapter.readArt', () => {
    it('reads a config loaded by loadWeaponConfig', () => {
        resetFake();
        fake.registry = makeRegistry();
        fake.registryAssets[CONFIG_SEARCH_ROOTS[0]] = [fakeAssetData('/W/Weapon_X', 'Weapon_X', 'PBZ_MainWeaponConfig_C')];
        fake.loadedAssets.set('/W/Weapon_X.Weapon_X', artConfig());
        const adapter = new UeGameAdapter();
        const path = adapter.loadWeaponConfig('Weapon_X');
        expect(path).toBe('/W/Weapon_X.Weapon_X');
        expect(adapter.readArt(path!).equipTags).toEqual(['Weapon.Sword']);
    });

    it('reads an asset found by the scan, and returns null when it cannot load', () => {
        resetFake();
        fake.registry = makeRegistry();
        fake.registryAssets[CONFIG_SEARCH_ROOTS[0]] = [fakeAssetData('/W/Weapon_X', 'Weapon_X', 'PBZ_MainWeaponConfig_C')];
        fake.loadedAssets.set('/W/Weapon_X.Weapon_X', artConfig());
        const adapter = new UeGameAdapter();
        const [asset] = adapter.findWeaponConfigAssets();
        expect(adapter.readArtAsset(asset)?.equipTags).toEqual(['Weapon.Sword']);
        fake.loadedAssets.delete(asset.path);
        expect(adapter.readArtAsset(asset)).toBeNull();
    });
});
