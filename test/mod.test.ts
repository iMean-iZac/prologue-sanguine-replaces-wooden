import { describe, expect, it, vi } from 'vitest';
import { ArtReader, DamageEditor, DamageReader, GameAdapter, MultiplierValues, SwapEditor } from '../src/game';
import { BUILD_TAG, MOD_VERSION, startMod, TICK_MS } from '../src/mod';

const PREFIX = '[PBZMOD] prologue-sanguine-replaces-wooden';

function setup(options: { debug?: boolean; registryReady?: boolean } = {}) {
    const lines: string[] = [];
    let targetFingerprint = 'wooden';
    let targetLook = 'wooden';
    let multipliers: MultiplierValues = {
        'Weapon Attack Multipliers': [['PhysicalDamage', 0.8], ['AngerDamage', 0.8]],
        'Weapon Attack Multipliers Normalized': [['PhysicalDamage', 1.12]],
    };
    const game: GameAdapter & SwapEditor & DamageReader & DamageEditor & ArtReader = {
        readArt: vi.fn((path: string) => ({ path, equipTags: [], inputs: [], abilities: [], errors: [] })),
        readArtAsset: vi.fn(() => null),
        readPlayer: vi.fn(() => ({
            status: 'no-game-instance' as const,
            map: '',
            backpack: null,
            slots: [],
            grantedWeaponAbilities: -1,
            grantedFamilies: '',
        })),
        readHeldConfig: vi.fn(() => null),
        isRegistryReady: vi.fn(() => options.registryReady ?? false),
        findWeaponConfigAssets: vi.fn(() => []),
        loadConfig: vi.fn(() => null),
        loadWeaponConfig: vi.fn((name: string) => `/W/${name}.${name}`),
        fingerprint: vi.fn((path: string, part: string) =>
            part === 'look' ? (path.includes('HeiMoShang') ? 'sanguine' : targetLook) : path.includes('HeiMoShang') ? 'heimo' : targetFingerprint,
        ),
        summary: vi.fn((_path: string, part: string) => (part === 'look' ? 'display=BP_X_C' : 'equip abilities=44')),
        saveOriginal: vi.fn(),
        hasOriginal: vi.fn(() => true),
        copyFields: vi.fn((_from: string, _to: string, part: string) => {
            if (part === 'look') targetLook = 'sanguine';
            else targetFingerprint = 'heimo';
            return { copied: ['Equip Abilities' as const], failed: [] };
        }),
        restoreOriginal: vi.fn((_path: string, part: string) => {
            if (part === 'look') targetLook = 'wooden';
            else targetFingerprint = 'wooden';
            return { copied: ['Equip Abilities' as const], failed: [] };
        }),
        isInSlot: vi.fn(() => false),
        readDamage: vi.fn((path: string) => ({
            path,
            multipliers: [],
            normalized: [],
            attackTypes: [],
            quality: 1,
            shachiQuality: 1,
            power: null,
            errors: [],
        })),
        pawnMap: vi.fn(() => null),
        readMultipliers: vi.fn(() => multipliers),
        writeMultipliers: vi.fn((_path: string, values: MultiplierValues) => {
            multipliers = values;
            return [];
        }),
    };
    let callback: (() => void) | undefined;
    const setIntervalFn = vi.fn((cb: () => void, _ms: number) => {
        callback = cb;
        return 7;
    });
    const clearIntervalFn = vi.fn();
    const mod = startMod({
        game,
        sink: { log: (l) => lines.push(l), error: (l) => lines.push(l) },
        setInterval: setIntervalFn,
        clearInterval: clearIntervalFn,
        debug: options.debug,
    });
    return { lines, game, mod, setIntervalFn, clearIntervalFn, tick: () => callback?.() };
}

describe('startMod', () => {
    it('logs the version and the swap rule, and schedules the tick', () => {
        const { lines, setIntervalFn } = setup();
        expect(lines).toEqual([
            `${PREFIX} [INFO] started (v${MOD_VERSION}${BUILD_TAG ? `+${BUILD_TAG}` : ''}, tick=${TICK_MS}ms): swap target=Weapon_Hun_WoodenSword source=Weapon_Hun_HeiMoShang_Prologue, look target=Weapon_Hun_WoodenSword source=Weapon_Hun_HeiMoShang_Prologue`,
        ]);
        expect(setIntervalFn).toHaveBeenCalledWith(expect.any(Function), TICK_MS);
    });

    it('runs the probe and the swap on each tick and writes their lines', () => {
        const { lines, game, tick } = setup({ debug: true, registryReady: true });
        tick();
        expect(game.readPlayer).toHaveBeenCalledTimes(1);
        expect(game.copyFields).toHaveBeenCalledTimes(2);
        expect(lines.some((l) => l.includes('[INFO] appearance applied'))).toBe(true);
        // The damage probe runs before the swaps, so the Wooden Sanguine is read before it changes.
        const damageLine = lines.findIndex((l) => l.includes('damage[Weapon_Hun_WoodenSword] ('));
        const swapLine = lines.findIndex((l) => l.includes('swap applied'));
        expect(damageLine).toBeGreaterThan(-1);
        expect(damageLine).toBeLessThan(swapLine);
        expect(lines).toContain(`${PREFIX} [WARN] no player yet (status=no-game-instance, map=?)`);
        expect(lines.some((l) => l.includes('[INFO] swap applied'))).toBe(true);
        expect(lines).toContain(`${PREFIX} [DEBUG] tick 1`);
    });

    it('stop() restores the moveset, clears the timer, logs "stopped", and is safe to call twice', async () => {
        const { lines, mod, tick, game, clearIntervalFn } = setup({ registryReady: true });
        tick();
        tick();
        await mod.stop();
        await mod.stop();
        expect(game.restoreOriginal).toHaveBeenCalledTimes(2);
        expect(game.restoreOriginal).toHaveBeenCalledWith(expect.any(String), 'moveset');
        expect(game.restoreOriginal).toHaveBeenCalledWith(expect.any(String), 'look');
        expect(clearIntervalFn).toHaveBeenCalledTimes(1);
        expect(clearIntervalFn).toHaveBeenCalledWith(7);
        const restoredAt = lines.findIndex((l) => l.includes('restored original moveset'));
        const stoppedAt = lines.findIndex((l) => l.includes('stopped after 2 tick(s)'));
        expect(restoredAt).toBeGreaterThan(-1);
        expect(stoppedAt).toBeGreaterThan(restoredAt);
    });

    it('applies Mods Menu settings to the swaps: off at start, then on, then the look alone off', async () => {
        const lines: string[] = [];
        const { game } = setup({ registryReady: true });
        const values: Record<string, unknown> = { Enabled: false, Look: true, DamageScale: 1 };
        let notify: ((v: unknown) => void) | undefined;
        const unsubscribe = vi.fn();
        const remove = vi.fn();
        const menu = {
            version: '1.4.0',
            api: { version: 5, has: () => true },
            register: vi.fn(() => ({
                ok: true,
                settings: {
                    get: () => ({ ...values }),
                    subscribe: (fn: (v: unknown) => void) => {
                        notify = fn;
                        return unsubscribe;
                    },
                    remove,
                },
            })),
        };
        let callback: (() => void) | undefined;
        const mod = startMod({
            game,
            globals: () => ({ PBZModsMenu: menu }),
            sink: { log: (l) => lines.push(l), error: (l) => lines.push(l) },
            setInterval: (cb) => {
                callback = cb;
                return 1;
            },
            clearInterval: () => undefined,
        });
        // Registered before the first tick, with Enabled off: nothing is swapped.
        expect(menu.register).toHaveBeenCalledTimes(1);
        expect(lines).toContain(`${PREFIX} [INFO] settings: registered with Mods Menu 1.4.0 (API 5): Enabled=false Look=true DamageScale=1.00 RebornPassiveTest=false`);
        callback?.();
        callback?.();
        expect(game.copyFields).not.toHaveBeenCalled();

        notify?.({ Enabled: true, Look: true, DamageScale: 1 });
        callback?.();
        expect(game.copyFields).toHaveBeenCalledTimes(2);
        expect(lines).toContain(`${PREFIX} [INFO] settings changed: Enabled false -> true`);

        notify?.({ Enabled: true, Look: false, DamageScale: 1 });
        expect(game.restoreOriginal).toHaveBeenCalledTimes(1);
        expect(game.restoreOriginal).toHaveBeenCalledWith(expect.any(String), 'look');

        await mod.stop();
        expect(unsubscribe).toHaveBeenCalledTimes(1);
        expect(remove).toHaveBeenCalledTimes(1);
        // The look was already restored; stop() restores only the moveset.
        expect(game.restoreOriginal).toHaveBeenCalledTimes(2);
        expect(game.restoreOriginal).toHaveBeenLastCalledWith(expect.any(String), 'moveset');
        // The damage scale stayed at x1.00: its maps were never read or written.
        expect(game.readMultipliers).not.toHaveBeenCalled();
        expect(game.writeMultipliers).not.toHaveBeenCalled();
    });

    it('applies the damage scale from Mods Menu, restores it with Enabled off, and on stop', async () => {
        const lines: string[] = [];
        const { game } = setup({ registryReady: true });
        let notify: ((v: unknown) => void) | undefined;
        const menu = {
            version: '1.4.0',
            api: { version: 5, has: () => true },
            register: vi.fn(() => ({
                ok: true,
                settings: {
                    get: () => ({ Enabled: true, Look: true, DamageScale: 0.75 }),
                    subscribe: (fn: (v: unknown) => void) => {
                        notify = fn;
                        return () => undefined;
                    },
                },
            })),
        };
        let callback: (() => void) | undefined;
        const mod = startMod({
            game,
            globals: () => ({ PBZModsMenu: menu }),
            sink: { log: (l) => lines.push(l), error: (l) => lines.push(l) },
            setInterval: (cb) => {
                callback = cb;
                return 1;
            },
            clearInterval: () => undefined,
        });
        callback?.();
        expect(game.writeMultipliers).toHaveBeenLastCalledWith('/W/Weapon_Hun_WoodenSword.Weapon_Hun_WoodenSword', {
            'Weapon Attack Multipliers': [['PhysicalDamage', 0.6], ['AngerDamage', 0.6]],
            'Weapon Attack Multipliers Normalized': [['PhysicalDamage', 0.84]],
        });
        expect(lines).toContain(
            `${PREFIX} [INFO] damage scale x0.75 applied to Weapon_Hun_WoodenSword: ` +
                'Weapon Attack Multipliers AngerDamage=0.6, PhysicalDamage=0.6; Normalized PhysicalDamage=0.84',
        );

        notify?.({ Enabled: false, Look: true, DamageScale: 0.75 });
        callback?.();
        expect(game.readMultipliers('')).toEqual({
            'Weapon Attack Multipliers': [['PhysicalDamage', 0.8], ['AngerDamage', 0.8]],
            'Weapon Attack Multipliers Normalized': [['PhysicalDamage', 1.12]],
        });

        notify?.({ Enabled: true, Look: true, DamageScale: 1.25 });
        callback?.();
        expect(game.readMultipliers('')['Weapon Attack Multipliers']).toEqual([['PhysicalDamage', 1], ['AngerDamage', 1]]);

        await mod.stop();
        expect(game.readMultipliers('')['Weapon Attack Multipliers']).toEqual([['PhysicalDamage', 0.8], ['AngerDamage', 0.8]]);
        expect(lines).toContain(`${PREFIX} [INFO] damage scale: restored the original multipliers of Weapon_Hun_WoodenSword`);
    });

    it('uses a custom swap rule when given one', () => {
        const lines: string[] = [];
        const { game } = setup();
        startMod({
            game,
            swap: { target: 'A', source: 'B' },
            sink: { log: (l) => lines.push(l), error: (l) => lines.push(l) },
            setInterval: () => 1,
            clearInterval: () => undefined,
        });
        expect(lines[0]).toContain('swap target=A source=B');
    });
});
