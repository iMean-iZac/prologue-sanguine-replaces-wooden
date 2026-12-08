import { beforeEach, describe, expect, it, vi } from 'vitest';
import { objectPath, snapshotConfig, UeGameAdapter } from '../src/ueGame';
import { fakeAssetData, fakeClass, fakeConfig, fakeObject, FakeTArray, FakeTMap, fakeTag } from './fakes';
import { puertsFake } from './stubs/puerts';
import { fake, makeRegistry, resetFake } from './stubs/ue';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

const WOODEN_PKG = '/PBZCombatAsset/ActorData/Players/Hun/Weapon/DA_WoodenSword';
const HEIMO_PKG = '/PBZCombatAsset/ActorData/Players/Hun/Weapon/Tang/DA_HeiMoShang';

function pawnWith(component: unknown): Any {
    return { GetComponentByClass: (cls: unknown) => (cls === 'CharacterWeaponsComponent' ? component : null) };
}

function weaponsComponent(slots: [string, Any[], number][], removedFirst = false): Any {
    const tags = new Map<string, Any>();
    const entries: ([Any, Any] | null)[] = removedFirst ? [null] : [];
    for (const [name, configs] of slots) {
        const tag = fakeTag(name);
        tags.set(name, tag);
        entries.push([tag, { Weapons: new FakeTArray(configs.map((c) => ({ WeaponConfig: c }))) }]);
    }
    return {
        RuntimeWeaponData: new FakeTMap(entries),
        WeaponAbilities: new FakeTMap([[fakeClass('GA_Hun_WoodenSword_A_C'), {}], [fakeClass('GA_Hun_HeiMoShang_A_C'), {}]]),
        SetSlotWeapon: vi.fn(),
        GetCurrentWeaponIndex: (tag: Any, _pending: boolean) => slots.find(([n]) => n === tag.TagName)![2],
    };
}

beforeEach(() => {
    resetFake();
    puertsFake.gameInstance = null;
});

describe('objectPath', () => {
    it('joins the package name and the object name', () => {
        expect(objectPath(fakeObject('DA_X', '/Game/DA_X') as Any)).toBe('/Game/DA_X.DA_X');
    });
    it('uses the bare name when there is no outer', () => {
        expect(objectPath(fakeObject('Orphan') as Any)).toBe('Orphan');
    });
});

describe('snapshotConfig', () => {
    it('reads every list, the change-armed ability and the class name', () => {
        const config = fakeConfig(
            WOODEN_PKG,
            'DA_WoodenSword',
            {
                'Owning Abilities': ['GA_Hun_WoodenSword_A_C'],
                'Equip Abilities': ['GA_Hun_WoodenSword_B_C'],
                'Owning Passive Abilities': [],
                'Equip Passive Abilities': [],
                'Change Weapon Abilities': [],
                'Linked Anim Layers': ['ABP_Wooden_C'],
            },
            'GA_Draw_C',
        );
        const snap = snapshotConfig(config as Any);
        expect(snap.path).toBe(`${WOODEN_PKG}.DA_WoodenSword`);
        expect(snap.className).toBe('PBZ_MainWeaponConfig_C');
        expect(snap.lists['Owning Abilities']).toEqual(['GA_Hun_WoodenSword_A_C']);
        expect(snap.lists['Linked Anim Layers']).toEqual(['ABP_Wooden_C']);
        expect(snap.changeArmedAbility).toBe('GA_Draw_C');
        expect(snap.errors).toEqual([]);
    });

    it('records missing properties, null classes and throwing reads as errors', () => {
        const config = fakeConfig(WOODEN_PKG, 'DA', { 'Owning Abilities': [] });
        config['Owning Abilities'] = new FakeTArray([null]);
        Object.defineProperty(config, 'Equip Abilities', {
            get() {
                throw new Error('bad read');
            },
        });
        Object.defineProperty(config, 'Change Armed Ability', {
            get() {
                throw new Error('bad class');
            },
        });
        const snap = snapshotConfig(config as Any);
        expect(snap.lists['Owning Abilities']).toEqual(['<null>']);
        expect(snap.errors).toContain('Equip Abilities: Error: bad read');
        expect(snap.errors).toContain('Owning Passive Abilities: property not found');
        expect(snap.errors).toContain('Change Armed Ability: Error: bad class');
        expect(snap.changeArmedAbility).toBeNull();
    });
});

describe('UeGameAdapter.readPlayer', () => {
    it('reports no-game-instance before the game is up', () => {
        expect(new UeGameAdapter().readPlayer()).toEqual({
            status: 'no-game-instance',
            map: '',
            backpack: null,
            slots: [],
            grantedWeaponAbilities: -1,
            grantedFamilies: '',
        });
    });

    it('reports no-pawn with the map name when there is no valid pawn', () => {
        puertsFake.gameInstance = {};
        fake.levelName = 'MainMenu';
        expect(new UeGameAdapter().readPlayer()).toMatchObject({ status: 'no-pawn', map: 'MainMenu' });
        fake.pawn = pawnWith(null);
        fake.pawnValid = false;
        expect(new UeGameAdapter().readPlayer().status).toBe('no-pawn');
    });

    it('reports no-weapons-component when the pawn has none', () => {
        puertsFake.gameInstance = {};
        fake.pawn = pawnWith(null);
        expect(new UeGameAdapter().readPlayer()).toMatchObject({ status: 'no-weapons-component', slots: [] });
    });

    it('reads every slot, the held index and the backpack, and keeps the held config', () => {
        puertsFake.gameInstance = {};
        const wooden = fakeConfig(WOODEN_PKG, 'DA_WoodenSword', { 'Owning Abilities': ['GA_Hun_WoodenSword_A_C'] });
        fake.pawn = pawnWith(weaponsComponent([['Weapon.Main', [wooden, null], 0], ['Weapon.Sub', [], -1]], true));
        fake.backpack = { MainWeapons: new FakeTArray(['W1', 'W2']), CurrentMainWeaponID: 'W1', CurrentWeaponIndex: 0 };

        const adapter = new UeGameAdapter();
        const state = adapter.readPlayer();
        expect(state).toEqual({
            status: 'ok',
            map: 'TestMap',
            backpack: { currentWeaponId: 'W1', currentIndex: 0, mainWeapons: ['W1', 'W2'] },
            slots: [
                { slot: 'Weapon.Main', currentIndex: 0, weaponPaths: [`${WOODEN_PKG}.DA_WoodenSword`, ''] },
                { slot: 'Weapon.Sub', currentIndex: -1, weaponPaths: [] },
            ],
            grantedWeaponAbilities: 2,
            grantedFamilies: 'HeiMoShang=1, WoodenSword=1',
        });
        expect(adapter.readHeldConfig('Weapon.Main')?.lists['Owning Abilities']).toEqual(['GA_Hun_WoodenSword_A_C']);
        expect(adapter.readHeldConfig('Weapon.Sub')).toBeNull();
    });

    it('handles a slot entry without data', () => {
        puertsFake.gameInstance = {};
        const tag = fakeTag('Weapon.Main');
        fake.pawn = pawnWith({ RuntimeWeaponData: new FakeTMap([[tag, undefined]]), GetCurrentWeaponIndex: () => 0 });
        expect(new UeGameAdapter().readPlayer().slots).toEqual([{ slot: 'Weapon.Main', currentIndex: 0, weaponPaths: [] }]);
    });

    it('forgets held configs from the previous read', () => {
        puertsFake.gameInstance = {};
        const wooden = fakeConfig(WOODEN_PKG, 'DA_WoodenSword');
        fake.pawn = pawnWith(weaponsComponent([['Weapon.Main', [wooden], 0]]));
        const adapter = new UeGameAdapter();
        adapter.readPlayer();
        fake.pawn = null;
        adapter.readPlayer();
        expect(adapter.readHeldConfig('Weapon.Main')).toBeNull();
    });

    it('returns a null backpack when the subsystem is missing or throws', () => {
        puertsFake.gameInstance = {};
        fake.pawn = pawnWith(weaponsComponent([]));
        expect(new UeGameAdapter().readPlayer().backpack).toBeNull();
        fake.backpackThrows = true;
        expect(new UeGameAdapter().readPlayer()).toMatchObject({ status: 'ok', backpack: null });
    });
});

describe('UeGameAdapter registry', () => {
    it('is not ready without a registry or while it is loading', () => {
        const adapter = new UeGameAdapter();
        expect(adapter.isRegistryReady()).toBe(false);
        fake.registry = makeRegistry(true);
        expect(adapter.isRegistryReady()).toBe(false);
        fake.registry = makeRegistry(false);
        expect(adapter.isRegistryReady()).toBe(true);
    });

    it('throws a clear error when searching without a registry', () => {
        expect(() => new UeGameAdapter().findWeaponConfigAssets()).toThrow('AssetRegistry unavailable');
    });

    it('finds weapon config assets under the search roots, skipping other classes and duplicates', () => {
        fake.registry = makeRegistry();
        const heimo = fakeAssetData(HEIMO_PKG, 'DA_HeiMoShang', 'PBZ_MainWeaponConfig_C');
        fake.registryAssets['/PBZCombatAsset/ActorData/Players'] = [
            fakeAssetData(WOODEN_PKG, 'DA_WoodenSword', 'PBZ_MainWeaponConfig_C'),
            fakeAssetData('/PBZCombatAsset/X/GA_Hun_A', 'GA_Hun_A', 'BlueprintGeneratedClass'),
            heimo,
        ];
        fake.registryAssets['/PBZCombatAsset/Prototypes'] = [heimo];
        const found = new UeGameAdapter().findWeaponConfigAssets();
        expect(found).toEqual([
            { path: `${WOODEN_PKG}.DA_WoodenSword`, name: 'DA_WoodenSword', className: 'PBZ_MainWeaponConfig_C' },
            { path: `${HEIMO_PKG}.DA_HeiMoShang`, name: 'DA_HeiMoShang', className: 'PBZ_MainWeaponConfig_C' },
        ]);
    });

    it('loads a found config and reads it; returns null for unknown or unloadable assets', () => {
        fake.registry = makeRegistry();
        fake.registryAssets['/PBZCombatAsset/ActorData/Players'] = [
            fakeAssetData(HEIMO_PKG, 'DA_HeiMoShang', 'PBZ_MainWeaponConfig_C'),
            fakeAssetData(WOODEN_PKG, 'DA_WoodenSword', 'PBZ_MainWeaponConfig_C'),
        ];
        fake.loadedAssets.set(
            `${HEIMO_PKG}.DA_HeiMoShang`,
            fakeConfig(HEIMO_PKG, 'DA_HeiMoShang', { 'Owning Abilities': ['GA_Hun_HeiMoShang_A_C'] }),
        );
        const adapter = new UeGameAdapter();
        const [heimo, wooden] = adapter.findWeaponConfigAssets();
        expect(adapter.loadConfig(heimo)?.lists['Owning Abilities']).toEqual(['GA_Hun_HeiMoShang_A_C']);
        expect(adapter.loadConfig(wooden)).toBeNull();
        expect(adapter.loadConfig({ path: '/Nope.Nope', name: 'Nope', className: 'C' })).toBeNull();
    });
});
