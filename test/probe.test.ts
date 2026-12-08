import { beforeEach, describe, expect, it } from 'vitest';
import { AssetRef, ConfigSnapshot, GameAdapter, PlayerState } from '../src/game';
import { Logger } from '../src/logger';
import { playerKey, Probe } from '../src/probe';

const WOODEN = '/PBZCombatAsset/ActorData/Players/Hun/Weapon/DA_WoodenSword.DA_WoodenSword';
const HEIMO = '/PBZCombatAsset/ActorData/Players/Hun/Weapon/Tang/DA_HeiMoShang.DA_HeiMoShang';

function config(path: string, owning: string[], extra: Partial<ConfigSnapshot> = {}): ConfigSnapshot {
    return {
        path,
        className: 'PBZ_MainWeaponConfig_C',
        lists: { 'Owning Abilities': owning, 'Equip Abilities': [] },
        changeArmedAbility: null,
        errors: [],
        ...extra,
    };
}

function okState(overrides: Partial<PlayerState> = {}): PlayerState {
    return {
        status: 'ok',
        map: 'Prologue',
        backpack: { currentWeaponId: 'W_Wooden', currentIndex: 0, mainWeapons: ['W_Wooden', 'W_Other'] },
        slots: [{ slot: 'Weapon.Main', currentIndex: 0, weaponPaths: [WOODEN, ''] }],
        grantedWeaponAbilities: 36,
        grantedFamilies: 'WoodenSword=26, Tang=10',
        ...overrides,
    };
}

class FakeGame implements GameAdapter {
    player: PlayerState = { status: 'no-game-instance', map: '', backpack: null, slots: [], grantedWeaponAbilities: -1, grantedFamilies: '' };
    held: Record<string, ConfigSnapshot | null> = {};
    registryReady = false;
    assets: AssetRef[] = [];
    loaded: Record<string, ConfigSnapshot | null> = {};
    readPlayerError: Error | null = null;
    findError: Error | null = null;
    calls = { readHeldConfig: 0, find: 0, load: 0 };

    readPlayer(): PlayerState {
        if (this.readPlayerError) throw this.readPlayerError;
        return this.player;
    }
    readHeldConfig(slot: string): ConfigSnapshot | null {
        this.calls.readHeldConfig++;
        return this.held[slot] ?? null;
    }
    isRegistryReady(): boolean {
        return this.registryReady;
    }
    findWeaponConfigAssets(): AssetRef[] {
        this.calls.find++;
        if (this.findError) throw this.findError;
        return this.assets;
    }
    loadConfig(asset: AssetRef): ConfigSnapshot | null {
        this.calls.load++;
        return this.loaded[asset.path] ?? null;
    }
}

let game: FakeGame;
let out: string[];
let probe: Probe;
let log: Logger;

function run(ticks = 1): string[] {
    for (let i = 0; i < ticks; i++) probe.tick();
    log.flush(Number.POSITIVE_INFINITY);
    const lines = out.map((l) => l.replace('[PBZMOD] t ', ''));
    out.length = 0;
    return lines;
}

beforeEach(() => {
    game = new FakeGame();
    out = [];
    log = new Logger('t', { log: (l) => out.push(l), error: (l) => out.push(l) });
    probe = new Probe(game, log);
});

describe('player probe', () => {
    it('warns once while there is no player, without repeating each tick', () => {
        const lines = run(5);
        expect(lines).toEqual(['[WARN] no player yet (status=no-game-instance, map=?)']);
    });

    it('warns again when the "no player" reason changes', () => {
        run();
        game.player = { status: 'no-pawn', map: 'MainMenu', backpack: null, slots: [], grantedWeaponAbilities: -1, grantedFamilies: '' };
        expect(run()).toEqual(['[WARN] no player yet (status=no-pawn, map=MainMenu)']);
    });

    it('logs map, backpack, slots and the held config with its abilities', () => {
        game.player = okState();
        game.held['Weapon.Main'] = config(WOODEN, ['/P/GA_Hun_WoodenSword_A.GA_Hun_WoodenSword_A_C', 'GA_Hun_WoodenSword_B_C'], {
            changeArmedAbility: 'GA_Hun_WoodenSword_Draw_C',
        });
        const lines = run();
        expect(lines).toEqual([
            '[INFO] player state found: map=Prologue granted weapon abilities=36',
            '[INFO] granted weapon ability families: WoodenSword=26, Tang=10',
            '[INFO] backpack: currentWeaponId=W_Wooden currentIndex=0 mainWeapons=[W_Wooden, W_Other]',
            '[INFO] slot Weapon.Main: current=0 weapons=[DA_WoodenSword, <empty>]',
            `[INFO] held[Weapon.Main] config=${WOODEN} class=PBZ_MainWeaponConfig_C`,
            '[INFO] held[Weapon.Main] Owning Abilities (2): GA_Hun_WoodenSword_A, GA_Hun_WoodenSword_B',
            '[INFO] held[Weapon.Main] Owning Abilities families: WoodenSword=2',
            '[INFO] held[Weapon.Main] Equip Abilities (0): <empty>',
            '[INFO] held[Weapon.Main] Change Armed Ability: GA_Hun_WoodenSword_Draw',
        ]);
    });

    it('does not log again while nothing changes, and logs "changed" when the weapon changes', () => {
        game.player = okState();
        game.held['Weapon.Main'] = config(WOODEN, []);
        run();
        expect(run(3)).toEqual([]);
        expect(game.calls.readHeldConfig).toBe(1);

        game.player = okState({ slots: [{ slot: 'Weapon.Main', currentIndex: 1, weaponPaths: [WOODEN, HEIMO] }] });
        game.held['Weapon.Main'] = config(HEIMO, ['GA_Hun_HeiMoShang_A_C']);
        const lines = run();
        expect(lines[0]).toBe('[INFO] player state changed: map=Prologue granted weapon abilities=36');
        expect(lines).toContain(`[INFO] held[Weapon.Main] config=${HEIMO} class=PBZ_MainWeaponConfig_C`);
    });

    it('logs again after a map change', () => {
        game.player = okState();
        run();
        game.player = okState({ map: 'Chapter1' });
        expect(run()[0]).toBe('[INFO] player state changed: map=Chapter1 granted weapon abilities=36');
    });

    it('skips the families line when the families are unknown', () => {
        game.player = okState({ grantedFamilies: '' });
        expect(run().some((l) => l.includes('ability families'))).toBe(false);
    });

    it('logs only the path of non-weapon configs such as medicine', () => {
        game.player = okState({ slots: [{ slot: 'Weapon.Item2', currentIndex: 0, weaponPaths: ['/Game/Medicine.Medicine'] }] });
        game.held['Weapon.Item2'] = {
            ...config('/Game/Medicine.Medicine', ['GA_Medicine_C']),
            className: 'PBZ_UseableItemConfig_C',
            errors: ['Linked Anim Layers: property not found'],
        };
        const lines = run();
        expect(lines).toContain('[INFO] held[Weapon.Item2] config=/Game/Medicine.Medicine class=PBZ_UseableItemConfig_C');
        expect(lines.filter((l) => l.includes('held[Weapon.Item2]'))).toHaveLength(1);
    });

    it('reports when no weapon is in hand', () => {
        game.player = okState({ slots: [{ slot: 'Weapon.Main', currentIndex: -1, weaponPaths: [WOODEN] }] });
        expect(run()).toContain('[INFO] slot Weapon.Main: no weapon in hand');
        expect(game.calls.readHeldConfig).toBe(0);
    });

    it('treats an empty weapon entry at the current index as no weapon', () => {
        game.player = okState({ slots: [{ slot: 'Weapon.Main', currentIndex: 1, weaponPaths: [WOODEN, ''] }] });
        expect(run()).toContain('[INFO] slot Weapon.Main: no weapon in hand');
    });

    it('warns when the backpack, slots or held config cannot be read', () => {
        game.player = okState({ backpack: null });
        let lines = run();
        expect(lines).toContain('[WARN] backpack: could not read PBZBackPackSubsystem');
        expect(lines).toContain('[WARN] slot Weapon.Main: could not read the held weapon config');

        game.player = okState({ slots: [] });
        lines = run();
        expect(lines).toContain('[WARN] no weapon slots on CharacterWeaponsComponent');
    });

    it('logs read errors from the config snapshot as warnings and skips unreadable lists', () => {
        game.player = okState();
        game.held['Weapon.Main'] = config(WOODEN, [], { lists: {}, errors: ['Owning Abilities: property not found'] });
        const lines = run();
        expect(lines).toContain('[WARN] held[Weapon.Main] Owning Abilities: property not found');
        expect(lines.some((l) => l.includes('Owning Abilities ('))).toBe(false);
    });

    it('shows ? and <none> for an unknown map and empty weapon id', () => {
        game.player = okState({ map: '', backpack: { currentWeaponId: '', currentIndex: -1, mainWeapons: [] } });
        const lines = run();
        expect(lines[0]).toBe('[INFO] player state found: map=? granted weapon abilities=36');
        expect(lines[2]).toBe('[INFO] backpack: currentWeaponId=<none> currentIndex=-1 mainWeapons=[]');
    });

    it('logs an error once when reading the player throws, and keeps running', () => {
        game.readPlayerError = new Error('boom');
        expect(run(3)).toEqual(['[ERROR] player probe failed: Error: boom']);
        game.readPlayerError = null;
        game.player = okState();
        expect(run()[0]).toBe('[INFO] player state found: map=Prologue granted weapon abilities=36');
    });
});

describe('errors from both steps', () => {
    it('logs each repeating error once, even when both steps fail every tick', () => {
        game.readPlayerError = new Error('player boom');
        game.registryReady = true;
        game.findError = new Error('registry boom');
        expect(run(5)).toEqual([
            '[ERROR] player probe failed: Error: player boom',
            '[ERROR] registry search failed: Error: registry boom',
        ]);
    });

    it('logs the error again if it comes back after a successful read', () => {
        game.readPlayerError = new Error('boom');
        run();
        game.readPlayerError = null;
        run();
        game.readPlayerError = new Error('boom');
        expect(run()).toEqual(['[ERROR] player probe failed: Error: boom']);
    });
});

describe('registry search', () => {
    beforeEach(() => {
        probe = new Probe(game, log, { registryWarnAfterTicks: 3 });
        game.player = okState({ backpack: null, slots: [] });
        run(); // consume player lines (registry wait tick 1)
    });

    it('waits for the registry and warns once if it takes long', () => {
        expect(run()).toEqual([]);
        expect(run()).toEqual(['[WARN] asset registry still not ready after 3 ticks, still waiting']);
        expect(run(5)).toEqual([]);
        expect(probe.isRegistryDone()).toBe(false);
        expect(game.calls.find).toBe(0);
    });

    it('lists configs, then loads and logs every HeiMoShang candidate once', () => {
        game.registryReady = true;
        game.assets = [
            { path: WOODEN, name: 'DA_WoodenSword', className: 'PBZ_MainWeaponConfig_C' },
            { path: HEIMO, name: 'DA_HeiMoShang', className: 'PBZ_MainWeaponConfig_C' },
        ];
        game.loaded[HEIMO] = config(HEIMO, ['GA_Hun_HeiMoShang_A_C', 'GA_Hun_HeiMoShang_AA_C', 'GA_HeiMoShang_RebornPassive_C']);
        const lines = run();
        expect(lines).toEqual([
            '[INFO] registry: found 2 weapon config asset(s)',
            '[INFO] registry configs (2): DA_WoodenSword [PBZ_MainWeaponConfig_C], DA_HeiMoShang [PBZ_MainWeaponConfig_C]',
            `[INFO] source candidate: ${HEIMO}`,
            `[INFO] source[DA_HeiMoShang] config=${HEIMO} class=PBZ_MainWeaponConfig_C`,
            '[INFO] source[DA_HeiMoShang] Owning Abilities (3): GA_Hun_HeiMoShang_A, GA_Hun_HeiMoShang_AA, GA_HeiMoShang_RebornPassive',
            '[INFO] source[DA_HeiMoShang] Owning Abilities families: HeiMoShang=2, other=1',
            '[INFO] source[DA_HeiMoShang] Equip Abilities (0): <empty>',
            '[INFO] source[DA_HeiMoShang] Change Armed Ability: <none>',
        ]);
        expect(probe.isRegistryDone()).toBe(true);
        run(3);
        expect(game.calls.find).toBe(1);
    });

    it('matches candidates by path when the name does not match', () => {
        game.registryReady = true;
        game.assets = [{ path: '/X/HeiMoShang/DA_Config.DA_Config', name: 'DA_Config', className: 'C' }];
        expect(run()).toContain('[INFO] source candidate: /X/HeiMoShang/DA_Config.DA_Config');
    });

    it('warns when no config matches or a candidate fails to load', () => {
        game.registryReady = true;
        game.assets = [{ path: WOODEN, name: 'DA_WoodenSword', className: 'C' }];
        expect(run()).toContain('[WARN] registry: no weapon config matches /HeiMoShang/i');

        const other = new Probe(game, log, { sourcePattern: /Wooden/ });
        other.tick();
        log.flush(Number.POSITIVE_INFINITY);
        expect(out.map((l) => l.replace('[PBZMOD] t ', ''))).toContain('[WARN] source candidate DA_WoodenSword: could not load');
    });

    it('logs an error and stops searching when the search throws', () => {
        game.registryReady = true;
        game.findError = new Error('registry gone');
        expect(run()).toEqual(['[ERROR] registry search failed: Error: registry gone']);
        expect(probe.isRegistryDone()).toBe(true);
        run(3);
        expect(game.calls.find).toBe(1);
    });
});

describe('playerKey', () => {
    it('changes when any logged field changes', () => {
        const base = playerKey(okState());
        expect(playerKey(okState())).toBe(base);
        expect(playerKey(okState({ map: 'Other' }))).not.toBe(base);
        expect(playerKey(okState({ backpack: null }))).not.toBe(base);
        expect(playerKey(okState({ slots: [] }))).not.toBe(base);
        expect(playerKey(okState({ grantedWeaponAbilities: 80 }))).not.toBe(base);
        expect(playerKey(okState({ grantedFamilies: 'HeiMoShang=27' }))).not.toBe(base);
    });
});
