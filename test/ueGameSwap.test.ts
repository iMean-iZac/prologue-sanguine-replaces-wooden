import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LOOK_FIELDS, SWAP_FIELDS } from '../src/game';
import { describeDisplay, describeTrails, readField, UeGameAdapter, writeField } from '../src/ueGame';
import { fakeAssetData, fakeClass, fakeMemory, fakeObject, FakeObject, FakeTArray, FakeTMap, fakeTag } from './fakes';
import { puertsFake } from './stubs/puerts';
import { fake, makeRegistry, resetFake } from './stubs/ue';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

const ROOT = '/PBZCombatAsset/ActorData/Players';
const WOODEN_PKG = `${ROOT}/Hun/Weapon/WoodenSword/Weapon_Hun_WoodenSword`;
const HEIMO_PKG = `${ROOT}/Hun/Weapon/HeiMoShang/Weapon_Hun_HeiMoShang_Prologue`;
const WOODEN = `${WOODEN_PKG}.Weapon_Hun_WoodenSword`;
const HEIMO = `${HEIMO_PKG}.Weapon_Hun_HeiMoShang_Prologue`;

/** One WeaponDisplayData struct: the weapon actor class, its scabbard and where they attach. */
function displayEntry(family: string, scabbard: string | null = `SK_${family}_Scabbard`): Any {
    return {
        WeaponClass: fakeClass(`BP_Weapon_${family}_C`),
        UnarmedSocket: 'Socket_Back',
        ArmedSocket: 'Socket_Hand_R',
        ScabbardSocket: 'Socket_Waist',
        ScabbardMesh: scabbard ? fakeObject(scabbard, `/Game/Mesh/${scabbard}`) : null,
    };
}

/** One WeaponTrailData blueprint struct; its field names carry generated suffixes. */
function trailData(particle: string | null): Any {
    return {
        OnWeapon_11_835713DC43A5B89C575118937864B37D: true,
        Particle_18_D6348F8E4FAA4263E62C63AFE8750487: particle ? fakeObject(particle, `/Game/FX/${particle}`) : null,
    };
}

/** A full weapon config with every swap field. */
function weaponConfig(pkg: string, name: string, family: string, count: number): FakeObject {
    const abilities = (n: number) => new FakeTArray(Array.from({ length: n }, (_, i) => fakeClass(`GA_Hun_${family}_${i}_C`)));
    return fakeObject(name, pkg, 'PBZ_MainWeaponConfig_C', {
        'Owning Abilities': new FakeTArray([]),
        'Equip Abilities': abilities(count),
        'Owning Passive Abilities': new FakeTArray([]),
        'Equip Passive Abilities': abilities(1),
        'Change Weapon Abilities': abilities(2),
        'Linked Anim Layers': new FakeTArray([]),
        'Change Armed Ability': fakeClass(`GA_Hun_${family}_ChangeArmed_C`),
        'Weapon Combos': new FakeTMap([[`IA_Light_${family}`, `Bind_${family}`]]),
        'Attack Type Mapping': new FakeTMap([['Tag.A', `Tag.${family}`]]),
        'Weapon Attack Multipliers': new FakeTMap([['Tag.A', family === 'HeiMoShang' ? 2 : 1]]),
        'Weapon Attack Multipliers Normalized': new FakeTMap([['Tag.A', 1]]),
        'Display Data': new FakeTArray([displayEntry(family)]),
        Trails: new FakeTMap([[fakeTag('Weapon.Trail.Main'), trailData(`NS_Trail_${family}`)]]),
    });
}

let wooden: FakeObject;
let heimo: FakeObject;
let adapter: UeGameAdapter;

function names(array: Any): string[] {
    return array.items.map((c: Any) => c.GetName());
}

beforeEach(() => {
    resetFake();
    fakeMemory.structsByPointer = false;
    puertsFake.gameInstance = null;
    wooden = weaponConfig(WOODEN_PKG, 'Weapon_Hun_WoodenSword', 'WoodenSword', 3);
    heimo = weaponConfig(HEIMO_PKG, 'Weapon_Hun_HeiMoShang_Prologue', 'HeiMoShang', 5);
    fake.registry = makeRegistry();
    fake.registryAssets[ROOT] = [
        fakeAssetData(WOODEN_PKG, 'Weapon_Hun_WoodenSword', 'PBZ_MainWeaponConfig_C'),
        fakeAssetData(HEIMO_PKG, 'Weapon_Hun_HeiMoShang_Prologue', 'PBZ_MainWeaponConfig_C'),
    ];
    fake.loadedAssets.set(WOODEN, wooden);
    fake.loadedAssets.set(HEIMO, heimo);
    adapter = new UeGameAdapter();
});

describe('readField / writeField', () => {
    it('copies arrays, single classes and maps', () => {
        for (const field of SWAP_FIELDS) writeField(wooden as Any, field, readField(heimo as Any, field));
        expect(names(wooden['Equip Abilities'])).toEqual(names(heimo['Equip Abilities']));
        expect(wooden['Change Armed Ability']).toBe(heimo['Change Armed Ability']);
        expect(wooden['Weapon Combos'].entries).toEqual([['IA_Light_HeiMoShang', 'Bind_HeiMoShang']]);
    });

    it('keeps the Wooden Sanguine damage multipliers and passives (Stage 4)', () => {
        for (const field of SWAP_FIELDS) writeField(wooden as Any, field, readField(heimo as Any, field));
        expect(SWAP_FIELDS).not.toContain('Weapon Attack Multipliers');
        expect(SWAP_FIELDS).not.toContain('Weapon Attack Multipliers Normalized');
        expect(SWAP_FIELDS).not.toContain('Equip Passive Abilities');
        expect(wooden['Weapon Attack Multipliers'].Get('Tag.A')).toBe(1);
        expect(names(wooden['Equip Passive Abilities'])).toEqual(['GA_Hun_WoodenSword_0_C']);
    });

    it('skips removed map entries when reading', () => {
        heimo['Weapon Combos'] = new FakeTMap([null, ['IA', 'B']]);
        expect(readField(heimo as Any, 'Weapon Combos')).toEqual({ kind: 'map', entries: [['IA', 'B']] });
    });

    it('reads a missing class as null, and refuses missing containers', () => {
        delete heimo['Change Armed Ability'];
        expect(readField(heimo as Any, 'Change Armed Ability')).toEqual({ kind: 'class', value: null });
        delete heimo['Equip Abilities'];
        expect(() => readField(heimo as Any, 'Equip Abilities')).toThrow('property not found');
        expect(() => writeField(heimo as Any, 'Equip Abilities', { kind: 'array', items: [] })).toThrow('property not found');
    });
});

describe('UeGameAdapter as DamageReader', () => {
    beforeEach(() => {
        adapter.loadWeaponConfig('Weapon_Hun_HeiMoShang_Prologue');
        heimo['Weapon Attack Multipliers'] = new FakeTMap([null, [fakeTag('Attack.Light'), 1.5]]);
        heimo['Weapon Attack Multipliers Normalized'] = new FakeTMap([[fakeTag('Attack.Light'), 1]]);
        heimo['Attack Type Mapping'] = new FakeTMap([[fakeTag('Tag.A'), fakeTag('Attack.Light')], [null, null]]);
        heimo.QualityMultiplier = 1.2;
        heimo.ShachiQualityMultiplier = 0.8;
    });

    it('reads multipliers, attack types and quality without the power', () => {
        expect(adapter.readDamage(HEIMO, false)).toEqual({
            path: HEIMO,
            multipliers: [['Attack.Light', 1.5]],
            normalized: [['Attack.Light', 1]],
            attackTypes: [
                ['Tag.A', 'Attack.Light'],
                ['<null>', '<null>'],
            ],
            quality: 1.2,
            shachiQuality: 0.8,
            power: null,
            errors: [],
        });
        expect(fake.weaponPowerCalls).toHaveLength(0);
    });

    it('reports values it cannot read', () => {
        delete heimo['Attack Type Mapping'];
        delete heimo.QualityMultiplier;
        const d = adapter.readDamage(HEIMO, false);
        expect(d.attackTypes).toEqual([]);
        expect(d.quality).toBeNull();
        expect(d.errors).toEqual(['Attack Type Mapping: Error: property not found', 'QualityMultiplier: not a number (undefined)']);
    });

    it('reads the weapon power for the player pawn', () => {
        puertsFake.gameInstance = {};
        fake.pawn = { name: 'pawn' };
        fake.weaponPower = [210, 30];
        expect(adapter.readDamage(HEIMO, true).power).toEqual({ power: 210, shachi: 30 });
        expect(fake.weaponPowerCalls).toEqual([{ config: heimo, avatar: fake.pawn }]);
    });

    it('reports the power as unreadable without a pawn or when the call throws', () => {
        expect(adapter.readDamage(HEIMO, true).errors).toEqual(['GetWeaponPower: Error: no player pawn']);
        puertsFake.gameInstance = {};
        expect(adapter.readDamage(HEIMO, true).errors).toEqual(['GetWeaponPower: Error: no player pawn']);
        fake.pawn = {};
        fake.weaponPower = 'throw';
        const d = adapter.readDamage(HEIMO, true);
        expect(d.power).toBeNull();
        expect(d.errors).toEqual(['GetWeaponPower: Error: power boom']);
    });

    it('gives the map only when the player pawn exists', () => {
        expect(adapter.pawnMap()).toBeNull();
        puertsFake.gameInstance = {};
        expect(adapter.pawnMap()).toBeNull();
        fake.pawn = {};
        fake.pawnValid = false;
        expect(adapter.pawnMap()).toBeNull();
        fake.pawnValid = true;
        expect(adapter.pawnMap()).toBe('TestMap');
    });
});

describe('UeGameAdapter as SwapEditor', () => {
    it('loads weapon configs by asset name and returns null for unknown names', () => {
        expect(adapter.loadWeaponConfig('Weapon_Hun_WoodenSword')).toBe(WOODEN);
        expect(adapter.loadWeaponConfig('Weapon_Hun_HeiMoShang_Prologue')).toBe(HEIMO);
        expect(adapter.loadWeaponConfig('Weapon_Hun_Nope')).toBeNull();
    });

    it('does not match a name that is only a suffix of another asset', () => {
        expect(adapter.loadWeaponConfig('HeiMoShang_Prologue')).toBeNull();
    });

    it('returns null when the asset is registered but cannot be loaded', () => {
        fake.loadedAssets.delete(WOODEN);
        expect(adapter.loadWeaponConfig('Weapon_Hun_WoodenSword')).toBeNull();
    });

    it('fingerprints the moveset by Equip Abilities and Change Armed Ability, and counts abilities', () => {
        adapter.loadWeaponConfig('Weapon_Hun_WoodenSword');
        adapter.loadWeaponConfig('Weapon_Hun_HeiMoShang_Prologue');
        expect(adapter.fingerprint(WOODEN, 'moveset')).not.toBe(adapter.fingerprint(HEIMO, 'moveset'));
        expect(adapter.summary(WOODEN, 'moveset')).toBe('equip abilities=3');
        expect(adapter.summary(HEIMO, 'moveset')).toBe('equip abilities=5');
        delete wooden['Equip Abilities'];
        expect(adapter.summary(WOODEN, 'moveset')).toBe('equip abilities=0');
    });

    it('fingerprints and describes the look by Display Data and Trails', () => {
        adapter.loadWeaponConfig('Weapon_Hun_WoodenSword');
        adapter.loadWeaponConfig('Weapon_Hun_HeiMoShang_Prologue');
        expect(adapter.fingerprint(WOODEN, 'look')).not.toBe(adapter.fingerprint(HEIMO, 'look'));
        expect(adapter.summary(HEIMO, 'look')).toBe(
            'display=BP_Weapon_HeiMoShang_C (scabbard SK_HeiMoShang_Scabbard) [Socket_Back/Socket_Hand_R/Socket_Waist]; ' +
                'trails=Weapon.Trail.Main=NS_Trail_HeiMoShang',
        );
        heimo['Display Data'] = new FakeTArray([displayEntry('A', null), { ...displayEntry('B'), WeaponClass: null }]);
        expect(describeDisplay(heimo as Any)).toEqual([
            'BP_Weapon_A_C (scabbard none) [Socket_Back/Socket_Hand_R/Socket_Waist]',
            '<null> (scabbard SK_B_Scabbard) [Socket_Back/Socket_Hand_R/Socket_Waist]',
        ]);
        heimo['Display Data'] = new FakeTArray([]);
        heimo.Trails = new FakeTMap([]);
        expect(adapter.summary(HEIMO, 'look')).toBe('display=none; trails=none');
        delete heimo['Display Data'];
        expect(() => adapter.fingerprint(HEIMO, 'look')).toThrow('Display Data: property not found');
    });

    it('fingerprints and describes the passives by Equip Passive Abilities', () => {
        adapter.loadWeaponConfig('Weapon_Hun_WoodenSword');
        adapter.loadWeaponConfig('Weapon_Hun_HeiMoShang_Prologue');
        expect(adapter.fingerprint(WOODEN, 'passive')).not.toBe(adapter.fingerprint(HEIMO, 'passive'));
        expect(adapter.summary(HEIMO, 'passive')).toBe('equip passives=[GA_Hun_HeiMoShang_0]');
        const copied = adapter.copyFields(HEIMO, WOODEN, 'passive');
        expect(copied).toEqual({ copied: ['Equip Passive Abilities'], failed: [] });
        expect(adapter.fingerprint(WOODEN, 'passive')).toBe(adapter.fingerprint(HEIMO, 'passive'));
        delete heimo['Equip Passive Abilities'];
        expect(adapter.summary(HEIMO, 'passive')).toBe('equip passives=[]');
    });

    it('throws a clear error for configs it has not found', () => {
        expect(() => adapter.fingerprint('/Nope.Nope', 'moveset')).toThrow('config not loaded: /Nope.Nope');
    });

    it('copies the moveset but keeps the look, then restores the original', () => {
        adapter.loadWeaponConfig('Weapon_Hun_WoodenSword');
        adapter.loadWeaponConfig('Weapon_Hun_HeiMoShang_Prologue');
        const before = adapter.fingerprint(WOODEN, 'moveset');
        const look = adapter.fingerprint(WOODEN, 'look');

        expect(adapter.hasOriginal(WOODEN, 'moveset')).toBe(false);
        adapter.saveOriginal(WOODEN, 'moveset');
        expect(adapter.hasOriginal(WOODEN, 'moveset')).toBe(true);
        expect(adapter.hasOriginal(WOODEN, 'look')).toBe(false);

        const copied = adapter.copyFields(HEIMO, WOODEN, 'moveset');
        expect(copied).toEqual({ copied: [...SWAP_FIELDS], failed: [] });
        expect(adapter.fingerprint(WOODEN, 'moveset')).toBe(adapter.fingerprint(HEIMO, 'moveset'));
        expect(adapter.fingerprint(WOODEN, 'look')).toBe(look);

        adapter.saveOriginal(WOODEN, 'moveset'); // a second save must not overwrite the true original
        const restored = adapter.restoreOriginal(WOODEN, 'moveset');
        expect(restored.failed).toEqual([]);
        expect(adapter.fingerprint(WOODEN, 'moveset')).toBe(before);
        expect(wooden['Weapon Combos'].entries).toEqual([['IA_Light_WoodenSword', 'Bind_WoodenSword']]);
    });

    it('describes trails with no effect, no data or a removed entry', () => {
        heimo.Trails = new FakeTMap([null, [fakeTag('A'), trailData(null)], [null, null], [fakeTag('B'), {}]]);
        expect(describeTrails(heimo as Any)).toEqual(['A=none', '<null>=none', 'B=none']);
        delete heimo.Trails;
        expect(() => describeTrails(heimo as Any)).toThrow('Trails: property not found');
    });

    it('a different trail alone makes the look differ', () => {
        adapter.loadWeaponConfig('Weapon_Hun_WoodenSword');
        adapter.loadWeaponConfig('Weapon_Hun_HeiMoShang_Prologue');
        wooden['Display Data'] = new FakeTArray([displayEntry('HeiMoShang')]);
        expect(adapter.fingerprint(WOODEN, 'look')).not.toBe(adapter.fingerprint(HEIMO, 'look'));
    });

    it('copies the look but keeps the moveset, then restores the original look', () => {
        adapter.loadWeaponConfig('Weapon_Hun_WoodenSword');
        adapter.loadWeaponConfig('Weapon_Hun_HeiMoShang_Prologue');
        const moves = adapter.fingerprint(WOODEN, 'moveset');
        const look = adapter.fingerprint(WOODEN, 'look');

        adapter.saveOriginal(WOODEN, 'look');
        expect(adapter.copyFields(HEIMO, WOODEN, 'look')).toEqual({ copied: [...LOOK_FIELDS], failed: [] });
        expect(adapter.fingerprint(WOODEN, 'look')).toBe(adapter.fingerprint(HEIMO, 'look'));
        expect(adapter.fingerprint(WOODEN, 'moveset')).toBe(moves);

        expect(describeTrails(wooden as Any)).toEqual(['Weapon.Trail.Main=NS_Trail_HeiMoShang']);
        expect(adapter.restoreOriginal(WOODEN, 'look')).toEqual({ copied: ['Display Data', 'Trails'], failed: [] });
        expect(describeTrails(wooden as Any)).toEqual(['Weapon.Trail.Main=NS_Trail_WoodenSword']);
        expect(adapter.fingerprint(WOODEN, 'look')).toBe(look);
    });

    it('keeps separate originals for the moveset and the look', () => {
        adapter.loadWeaponConfig('Weapon_Hun_WoodenSword');
        adapter.loadWeaponConfig('Weapon_Hun_HeiMoShang_Prologue');
        const moves = adapter.fingerprint(WOODEN, 'moveset');
        const look = adapter.fingerprint(WOODEN, 'look');
        adapter.saveOriginal(WOODEN, 'moveset');
        adapter.copyFields(HEIMO, WOODEN, 'moveset');
        adapter.saveOriginal(WOODEN, 'look'); // saved after the moveset swap: must still hold the wooden look
        adapter.copyFields(HEIMO, WOODEN, 'look');
        adapter.restoreOriginal(WOODEN, 'look');
        expect(adapter.fingerprint(WOODEN, 'look')).toBe(look);
        expect(adapter.fingerprint(WOODEN, 'moveset')).toBe(adapter.fingerprint(HEIMO, 'moveset'));
        adapter.restoreOriginal(WOODEN, 'moveset');
        expect(adapter.fingerprint(WOODEN, 'moveset')).toBe(moves);
    });

    it('reports fields that could not be read or written', () => {
        adapter.loadWeaponConfig('Weapon_Hun_WoodenSword');
        adapter.loadWeaponConfig('Weapon_Hun_HeiMoShang_Prologue');
        delete heimo['Change Weapon Abilities'];
        delete wooden['Attack Type Mapping'];
        const result = adapter.copyFields(HEIMO, WOODEN, 'moveset');
        expect(result.failed).toEqual([
            'Change Weapon Abilities: Error: property not found',
            'Attack Type Mapping: Error: property not found',
        ]);
        expect(result.copied).not.toContain('Attack Type Mapping');
    });

    describe('safe originals (Stage 3 round 2: invisible weapon after restore)', () => {
        beforeEach(() => {
            fakeMemory.structsByPointer = true;
            puertsFake.gameInstance = { name: 'GI' };
            adapter.loadWeaponConfig('Weapon_Hun_WoodenSword');
            adapter.loadWeaponConfig('Weapon_Hun_HeiMoShang_Prologue');
        });

        it('restores the look from an untouched duplicate even after the original struct memory is freed', () => {
            const look = adapter.fingerprint(WOODEN, 'look');
            adapter.saveOriginal(WOODEN, 'look');
            expect(fake.duplicates).toEqual([{ source: wooden, outer: puertsFake.gameInstance }]);
            adapter.copyFields(HEIMO, WOODEN, 'look'); // empties the wooden containers: their old structs are freed
            expect(adapter.restoreOriginal(WOODEN, 'look')).toEqual({ copied: ['Display Data', 'Trails'], failed: [] });
            expect(adapter.fingerprint(WOODEN, 'look')).toBe(look);
            expect(describeDisplay(wooden as Any)[0]).toContain('BP_Weapon_WoodenSword_C');
        });

        it('shows the old bug: views of the original structs are garbage after the copy', () => {
            const views = readField(wooden as Any, 'Display Data');
            adapter.copyFields(HEIMO, WOODEN, 'look');
            writeField(wooden as Any, 'Display Data', views);
            expect(describeDisplay(wooden as Any)[0]).toBe('<null> (scabbard none) [null/null/null]');
        });

        it('makes one duplicate per config and shares it between the moveset and the look', () => {
            adapter.saveOriginal(WOODEN, 'moveset');
            adapter.saveOriginal(WOODEN, 'look');
            adapter.saveOriginal(WOODEN, 'look');
            expect(fake.duplicates).toHaveLength(1);
            expect(adapter.hasOriginal(WOODEN, 'moveset')).toBe(true);
        });

        it('refuses the look when no duplicate can be made, and changes nothing', () => {
            for (const mode of ['null', 'throw', 'wrong'] as const) {
                resetFake();
                fake.duplicate = mode;
                fake.registry = makeRegistry();
                fake.registryAssets[ROOT] = [fakeAssetData(WOODEN_PKG, 'Weapon_Hun_WoodenSword', 'PBZ_MainWeaponConfig_C')];
                fake.loadedAssets.set(WOODEN, wooden);
                adapter = new UeGameAdapter();
                adapter.loadWeaponConfig('Weapon_Hun_WoodenSword');
                expect(() => adapter.saveOriginal(WOODEN, 'look')).toThrow(
                    'could not keep a safe copy of the original look of Weapon_Hun_WoodenSword (DuplicateObject failed)',
                );
                expect(adapter.hasOriginal(WOODEN, 'look')).toBe(false);
            }
        });

        it('falls back to field values for the moveset when no duplicate can be made', () => {
            fake.duplicate = 'null';
            puertsFake.gameInstance = null;
            const moves = adapter.fingerprint(WOODEN, 'moveset');
            adapter.saveOriginal(WOODEN, 'moveset');
            expect(fake.duplicates[0].outer).toBeNull();
            adapter.copyFields(HEIMO, WOODEN, 'moveset');
            adapter.restoreOriginal(WOODEN, 'moveset');
            expect(adapter.fingerprint(WOODEN, 'moveset')).toBe(moves);
        });

        it('treats a duplicate whose fields cannot be read as no duplicate', () => {
            fake.duplicate = 'ok';
            delete wooden.Trails; // the duplicate has no Trails either, so fingerprinting it throws
            expect(() => adapter.saveOriginal(WOODEN, 'look')).toThrow('DuplicateObject failed');
        });
    });

    it('refuses to restore without a saved original', () => {
        adapter.loadWeaponConfig('Weapon_Hun_WoodenSword');
        expect(adapter.restoreOriginal(WOODEN, 'look')).toEqual({ copied: [], failed: ['all fields: no saved original'] });
    });

    describe('isInSlot', () => {
        function ownWooden(setSlotWeapon: Any = vi.fn()): Any {
            puertsFake.gameInstance = {};
            const tag = fakeTag('Weapon.Slot.Main');
            const component = {
                RuntimeWeaponData: new FakeTMap([[tag, { Weapons: new FakeTArray([{ WeaponConfig: heimo }, { WeaponConfig: wooden }]) }]]),
                WeaponAbilities: new FakeTMap([[null, {}]]),
                GetCurrentWeaponIndex: () => 0,
                SetSlotWeapon: setSlotWeapon,
                SetCurrentWeapon: vi.fn(),
            };
            fake.pawn = { GetComponentByClass: () => component };
            const state = adapter.readPlayer();
            return { component, state };
        }

        it('is true for a config in one of the player slots, and never moves weapons', () => {
            const { component, state } = ownWooden();
            expect(state.grantedFamilies).toBe('other=1');
            expect(adapter.isInSlot(WOODEN)).toBe(true);
            expect(component.SetSlotWeapon).not.toHaveBeenCalled();
            expect(component.SetCurrentWeapon).not.toHaveBeenCalled();
        });

        it('is false when the config is in no slot or there is no player', () => {
            expect(adapter.isInSlot(WOODEN)).toBe(false);
            fake.loadedAssets.set('/Other.Other', fakeObject('Other', '/Other'));
            ownWooden();
            expect(adapter.isInSlot('/Other.Other')).toBe(false);
        });
    });

    it('reports -1 granted abilities when WeaponAbilities cannot be read', () => {
        puertsFake.gameInstance = {};
        fake.pawn = {
            GetComponentByClass: () => ({ RuntimeWeaponData: new FakeTMap([]), GetCurrentWeaponIndex: () => -1 }),
        };
        const state = adapter.readPlayer();
        expect(state.grantedWeaponAbilities).toBe(-1);
        expect(state.grantedFamilies).toBe('');
    });
});

describe('UeGameAdapter as DamageEditor (menu stage 3)', () => {
    beforeEach(() => {
        adapter.loadWeaponConfig('Weapon_Hun_WoodenSword');
        wooden['Weapon Attack Multipliers'] = new FakeTMap([
            [fakeTag('PhysicalDamage'), 0.8],
            null,
            [fakeTag('AngerDamage'), 0.8],
            [fakeTag('DeflectDamage'), 0],
        ]);
        wooden['Weapon Attack Multipliers Normalized'] = new FakeTMap([[fakeTag('PhysicalDamage'), 1.12]]);
    });

    it('reads both multiplier maps by tag name, skipping removed entries', () => {
        expect(adapter.readMultipliers(WOODEN)).toEqual({
            'Weapon Attack Multipliers': [
                ['PhysicalDamage', 0.8],
                ['AngerDamage', 0.8],
                ['DeflectDamage', 0],
            ],
            'Weapon Attack Multipliers Normalized': [['PhysicalDamage', 1.12]],
        });
    });

    it('writes the listed tags, keeps the same keys in the same order, and adds no tag', () => {
        const keys = wooden['Weapon Attack Multipliers'].entries.filter(Boolean).map((e: Any) => e[0]);
        const failed = adapter.writeMultipliers(WOODEN, {
            'Weapon Attack Multipliers': [
                ['PhysicalDamage', 0.6],
                ['AngerDamage', 0.6],
                ['Unknown', 9],
            ],
            'Weapon Attack Multipliers Normalized': [['PhysicalDamage', 0.84]],
        });
        expect(failed).toEqual([]);
        expect(adapter.readMultipliers(WOODEN)).toEqual({
            'Weapon Attack Multipliers': [
                ['PhysicalDamage', 0.6],
                ['AngerDamage', 0.6],
                ['DeflectDamage', 0],
            ],
            'Weapon Attack Multipliers Normalized': [['PhysicalDamage', 0.84]],
        });
        expect(wooden['Weapon Attack Multipliers'].entries.map((e: Any) => e[0])).toEqual(keys);
    });

    it('reports a missing map when writing and throws when reading', () => {
        delete wooden['Weapon Attack Multipliers Normalized'];
        expect(() => adapter.readMultipliers(WOODEN)).toThrow('Weapon Attack Multipliers Normalized: property not found');
        const failed = adapter.writeMultipliers(WOODEN, {
            'Weapon Attack Multipliers': [['PhysicalDamage', 0.6]],
            'Weapon Attack Multipliers Normalized': [],
        });
        expect(failed).toEqual(['Weapon Attack Multipliers Normalized: Error: property not found']);
        expect(wooden['Weapon Attack Multipliers'].Get(wooden['Weapon Attack Multipliers'].GetKey(0))).toBe(0.6);
    });

    it('throws when the config is not loaded', () => {
        expect(() => adapter.readMultipliers('/Nope.Nope')).toThrow('config not loaded');
    });

    it('reads a null tag as <null>', () => {
        wooden['Weapon Attack Multipliers Normalized'] = new FakeTMap([[null, 1]]);
        expect(adapter.readMultipliers(WOODEN)['Weapon Attack Multipliers Normalized']).toEqual([['<null>', 1]]);
    });
});
