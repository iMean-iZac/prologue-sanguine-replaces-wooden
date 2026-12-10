import { describe, expect, it, vi } from 'vitest';
import { Logger } from '../src/logger';
import { MAX_REPORTED, MenuApi, MenuRegisterResult, MODS_MENU_WAIT_TICKS, ModsMenuSettings } from '../src/modsMenu';
import { MENU_ID, ModSettings } from '../src/settings';

const P = '[PBZMOD] t';

/** A fake Mods Menu 1.4.0 that stores values and calls subscribers like the real one. */
function fakeMenu(options: { saved?: Record<string, unknown>; result?: Partial<MenuRegisterResult>; features?: string[] } = {}) {
    const values: Record<string, unknown> = { Enabled: true, Look: true, DamageScale: 1, ...options.saved };
    const subscribers: ((values: unknown) => void)[] = [];
    const unsubscribe = vi.fn();
    const remove = vi.fn(() => true);
    const features = options.features ?? ['register', 'subscribe', 'enabledWhen', 'apply', 'unregister'];
    const menu = {
        version: '1.4.0',
        api: { version: 5, has: (name: string) => features.includes(name) },
        register: vi.fn((_descriptor: Record<string, unknown>): MenuRegisterResult => ({
            ok: true,
            issues: [],
            warnings: [],
            settings: {
                get: () => ({ ...values }),
                subscribe: (fn: (values: unknown) => void) => {
                    subscribers.push(fn);
                    return unsubscribe;
                },
                remove,
            },
            ...options.result,
        })),
        unregister: vi.fn(() => true),
    } satisfies MenuApi;
    /** The player changes a row and the menu saves it. */
    const save = (change: Record<string, unknown>) => {
        Object.assign(values, change);
        for (const fn of subscribers) fn({ ...values });
    };
    return { menu, save, unsubscribe, remove, subscribers };
}

function setup(globals: () => object, waitTicks?: number) {
    const lines: string[] = [];
    const log = new Logger('t', { log: (l) => lines.push(l), error: (l) => lines.push(l) });
    const changes: ModSettings[] = [];
    const settings = new ModsMenuSettings(globals, log, '1.1.0-test', (s) => changes.push(s), waitTicks);
    const tick = (n = 1) => {
        for (let i = 0; i < n; i++) settings.tick();
        return flush();
    };
    const flush = () => {
        log.flush(Number.POSITIVE_INFINITY);
        return lines.splice(0);
    };
    return { settings, tick, flush, changes };
}

describe('ModsMenuSettings', () => {
    it('registers on the first tick with the saved values and calls the mod only when they differ from the defaults', () => {
        const { menu } = fakeMenu();
        const { settings, tick, changes } = setup(() => ({ PBZModsMenu: menu }));
        expect(tick()).toEqual([`${P} [INFO] settings: registered with Mods Menu 1.4.0 (API 5): Enabled=true Look=true DamageScale=1.00 RebornPassiveTest=false`]);
        expect(settings.getState()).toBe('registered');
        expect(changes).toEqual([]);
        expect(menu.register).toHaveBeenCalledTimes(1);
        expect(menu.register.mock.calls[0][0]).toMatchObject({ id: MENU_ID, version: '1.1.0-test' });
        expect(tick(3)).toEqual([]);
        expect(menu.register).toHaveBeenCalledTimes(1);
    });

    it('applies saved values that differ from the defaults at registration', () => {
        const { menu } = fakeMenu({ saved: { Look: 'Off' } });
        const { settings, tick, changes } = setup(() => ({ PBZModsMenu: menu }));
        expect(tick()).toEqual([`${P} [INFO] settings: registered with Mods Menu 1.4.0 (API 5): Enabled=true Look=false DamageScale=1.00 RebornPassiveTest=false`]);
        expect(changes).toEqual([{ enabled: true, look: false, damageScale: 1, rebornPassive: false }]);
        expect(settings.current()).toEqual({ enabled: true, look: false, damageScale: 1, rebornPassive: false });
    });

    it('passes each saved change to the mod and logs it', () => {
        const { menu, save } = fakeMenu();
        const { tick, flush, changes } = setup(() => ({ PBZModsMenu: menu }));
        tick();
        save({ Enabled: false });
        expect(flush()).toEqual([`${P} [INFO] settings changed: Enabled true -> false`]);
        expect(changes).toEqual([{ enabled: false, look: true, damageScale: 1, rebornPassive: false }]);
        save({ Enabled: false });
        expect(flush()).toEqual([]);
        expect(changes).toHaveLength(1);
    });

    it('keeps the current value and warns when a saved value is invalid', () => {
        const { menu, save } = fakeMenu();
        const { tick, flush, changes } = setup(() => ({ PBZModsMenu: menu }));
        tick();
        save({ Look: 'sideways' });
        expect(flush()).toEqual([`${P} [WARN] settings: Look="sideways" is not On or Off; keeping true`]);
        expect(changes).toEqual([]);
    });

    it('logs and survives a listener that throws', () => {
        const { menu, save } = fakeMenu();
        const lines: string[] = [];
        const log = new Logger('t', { log: (l) => lines.push(l), error: (l) => lines.push(l) });
        const settings = new ModsMenuSettings(() => ({ PBZModsMenu: menu }), log, 'v', () => {
            throw new Error('listener boom');
        });
        settings.tick();
        save({ Enabled: false });
        log.flush(Number.POSITIVE_INFINITY);
        expect(lines).toContain(`${P} [ERROR] settings: applying a change failed: Error: listener boom`);
    });

    it('waits for a menu that appears later', () => {
        const globals: Record<string, unknown> = {};
        const { settings, tick } = setup(() => globals);
        expect(tick(3)).toEqual([]);
        globals.PBZModsMenu = fakeMenu().menu;
        expect(tick()[0]).toContain('registered with Mods Menu 1.4.0');
        expect(settings.getState()).toBe('registered');
    });

    it('uses the defaults after the wait when there is no menu, once', () => {
        const { settings, tick, changes } = setup(() => ({}));
        expect(tick(MODS_MENU_WAIT_TICKS - 1)).toEqual([]);
        expect(tick()).toEqual([`${P} [INFO] settings: Mods Menu not found after 30 s; using defaults (Enabled=true Look=true DamageScale=1.00 RebornPassiveTest=false)`]);
        expect(settings.getState()).toBe('defaults');
        expect(tick(5)).toEqual([]);
        expect(changes).toEqual([]);
    });

    it('uses the defaults when reading the globals throws', () => {
        const { settings, tick } = setup(() => {
            throw new Error('boom');
        });
        expect(tick()).toEqual([`${P} [ERROR] settings: reading globalThis.PBZModsMenu failed (Error: boom); using defaults (Enabled=true Look=true DamageScale=1.00 RebornPassiveTest=false)`]);
        expect(settings.getState()).toBe('defaults');
    });

    it('uses the defaults on a menu without register()', () => {
        const old = { version: '0.9.8', api: { version: 2, has: () => false } };
        const { tick } = setup(() => ({ PBZModsMenu: old }));
        expect(tick()).toEqual([
            `${P} [WARN] settings: Mods Menu 0.9.8 has no register() (Mods Menu 1.0.0 or later is needed); using defaults (Enabled=true Look=true DamageScale=1.00 RebornPassiveTest=false)`,
        ]);
        const noApi = setup(() => ({ PBZModsMenu: {} }));
        expect(noApi.tick()[0]).toContain('Mods Menu ? has no register()');
    });

    it('logs the issues and uses the defaults when the menu refuses the entry', () => {
        const issues = [{ path: 'requires', message: 'this Mods Menu 1.1.2 lacks apply' }];
        const { menu } = fakeMenu({ result: { ok: false, issues, settings: undefined } });
        const { settings, tick } = setup(() => ({ PBZModsMenu: menu }));
        expect(tick()).toEqual([
            `${P} [WARN] settings: Mods Menu issue: requires: this Mods Menu 1.1.2 lacks apply`,
            `${P} [WARN] settings: Mods Menu 1.4.0 refused the entry; using defaults (Enabled=true Look=true DamageScale=1.00 RebornPassiveTest=false)`,
        ]);
        expect(settings.getState()).toBe('defaults');
    });

    it('logs warnings and caps long lists', () => {
        const warnings = Array.from({ length: MAX_REPORTED + 2 }, (_, i) => ({ message: `w${i}` }));
        const { menu } = fakeMenu({ result: { warnings } });
        const { tick } = setup(() => ({ PBZModsMenu: menu }));
        const lines = tick();
        expect(lines[0]).toBe(`${P} [WARN] settings: Mods Menu warning: w0`);
        expect(lines).toContain(`${P} [WARN] settings: 2 more Mods Menu warning(s) not shown`);
        expect(lines[lines.length - 1]).toContain('registered with');
    });

    it('uses the defaults and takes the entry off when registering throws part-way', () => {
        const { menu } = fakeMenu();
        menu.register.mockImplementation(() => ({
            ok: true,
            settings: {
                get: () => ({ Enabled: true, Look: true, DamageScale: 1 }),
                subscribe: () => {
                    throw new Error('subscribe boom');
                },
            },
        }));
        const { settings, tick } = setup(() => ({ PBZModsMenu: menu }));
        expect(tick()).toEqual([
            `${P} [ERROR] settings: registering with Mods Menu 1.4.0 failed (Error: subscribe boom); using defaults (Enabled=true Look=true DamageScale=1.00 RebornPassiveTest=false)`,
        ]);
        expect(menu.unregister).toHaveBeenCalledWith(MENU_ID);
        expect(settings.getState()).toBe('defaults');
    });

    it('warns when subscribe() gives no unsubscribe function', () => {
        const { menu } = fakeMenu();
        menu.register.mockImplementation(() => ({ ok: true, settings: { get: () => ({ Enabled: true, Look: true, DamageScale: 1 }), subscribe: () => undefined } }));
        const { tick } = setup(() => ({ PBZModsMenu: menu }));
        expect(tick()).toContain(`${P} [WARN] settings: subscribe() returned no unsubscribe function`);
    });

    describe('stop', () => {
        it('unsubscribes, removes the entry, ignores later saves, and is safe twice', () => {
            const { menu, save, unsubscribe, remove } = fakeMenu();
            const { settings, tick, flush, changes } = setup(() => ({ PBZModsMenu: menu }));
            tick();
            settings.stop();
            settings.stop();
            expect(unsubscribe).toHaveBeenCalledTimes(1);
            expect(remove).toHaveBeenCalledTimes(1);
            expect(flush()).toEqual([`${P} [INFO] settings: entry removed from Mods Menu`]);
            save({ Enabled: false });
            expect(changes).toEqual([]);
            expect(settings.getState()).toBe('stopped');
            expect(tick()).toEqual([]);
        });

        it('falls back to unregister(id) without remove()', () => {
            const { menu } = fakeMenu();
            menu.register.mockImplementation(() => ({ ok: true, settings: { get: () => ({}), subscribe: () => () => undefined } }));
            const { settings, tick } = setup(() => ({ PBZModsMenu: menu }));
            tick();
            settings.stop();
            expect(menu.unregister).toHaveBeenCalledWith(MENU_ID);
        });

        it('still removes the entry when unsubscribe throws, and logs both failures', () => {
            const { menu, unsubscribe, remove } = fakeMenu();
            unsubscribe.mockImplementation(() => {
                throw new Error('unsub boom');
            });
            remove.mockImplementation(() => {
                throw new Error('remove boom');
            });
            const { settings, tick, flush } = setup(() => ({ PBZModsMenu: menu }));
            tick();
            expect(() => settings.stop()).not.toThrow();
            expect(flush()).toEqual([
                `${P} [WARN] settings: unsubscribe failed: Error: unsub boom`,
                `${P} [WARN] settings: removing the Mods Menu entry failed: Error: remove boom`,
            ]);
        });

        it('does nothing to the menu when it never registered', () => {
            const { settings, flush } = setup(() => ({}));
            settings.stop();
            expect(flush()).toEqual([]);
        });
    });
});
