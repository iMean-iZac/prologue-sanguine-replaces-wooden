// v1.1.0 menu stage 2: the mod's entry in Mods Menu.
//
// Menu stage 1 showed that globalThis.PBZModsMenu (Mods Menu 1.4.0) is visible from PBZModLoader:
// Mods Menu starts first and PBZModLoader runs after it in the same script environment. This module
// registers the settings with PBZModsMenu.register(), reads the saved values, and passes every saved
// change to the mod. stop() unsubscribes and removes the entry: Mods Menu keeps subscriptions per id
// across registrations, so a hot reload would otherwise leave the old instance subscribed.
//
// Without Mods Menu (or with one too old for the entry) the defaults apply, which is v1.0.

import { describeError, Logger } from './logger';
import { DEFAULT_SETTINGS, describeSettings, diffSettings, MENU_ID, menuDescriptor, ModSettings, readSettings } from './settings';

/** Name of the global object Mods Menu exposes. */
export const MODS_MENU_GLOBAL = 'PBZModsMenu';
/** Ticks (seconds) to wait for Mods Menu before using the defaults for this session. */
export const MODS_MENU_WAIT_TICKS = 30;
/** Most issues or warnings from register() written to the log. */
export const MAX_REPORTED = 10;

/** The object holding the globals: globalThis in game, a plain object in tests. */
export type Globals = () => object;

/** The parts of the Mods Menu API this module uses (guide for mod authors, API 5). */
export interface MenuIssue {
    path?: string;
    message?: string;
}

export interface MenuSettingsHandle {
    get(): unknown;
    subscribe(fn: (values: unknown, changed?: unknown) => void): unknown;
    remove?(): unknown;
}

export interface MenuRegisterResult {
    ok?: boolean;
    issues?: MenuIssue[];
    warnings?: MenuIssue[];
    settings?: MenuSettingsHandle;
}

export interface MenuApi {
    version?: unknown;
    api?: { version?: unknown; has?(name: string): boolean };
    register?(descriptor: Record<string, unknown>): MenuRegisterResult;
    unregister?(id: string): unknown;
}

export type MenuState = 'looking' | 'registered' | 'defaults' | 'stopped';

/** Called with the new settings after each change, and once at registration if they differ from the defaults. */
export type SettingsListener = (settings: ModSettings) => void;

export class ModsMenuSettings {
    private state: MenuState = 'looking';
    private ticks = 0;
    private settings: ModSettings = { ...DEFAULT_SETTINGS };
    private handle: MenuSettingsHandle | undefined;
    private unsubscribe: (() => void) | undefined;
    private menu: MenuApi | undefined;

    constructor(
        private readonly globals: Globals,
        private readonly log: Logger,
        private readonly version: string,
        private readonly onChange: SettingsListener,
        private readonly waitTicks: number = MODS_MENU_WAIT_TICKS,
    ) {}

    getState(): MenuState {
        return this.state;
    }

    current(): ModSettings {
        return { ...this.settings };
    }

    /** Looks for Mods Menu and registers once it is there. Never throws; does nothing after an outcome. */
    tick(): void {
        if (this.state !== 'looking') return;
        this.ticks++;
        let menu: unknown;
        try {
            menu = (this.globals() as Record<string, unknown>)[MODS_MENU_GLOBAL];
        } catch (error) {
            this.useDefaults(`reading globalThis.${MODS_MENU_GLOBAL} failed (${describeError(error)})`, 'error');
            return;
        }
        if (menu === undefined || menu === null) {
            if (this.ticks >= this.waitTicks) this.useDefaults(`Mods Menu not found after ${this.ticks} s`, 'info');
            return;
        }
        this.register(menu as MenuApi);
    }

    /** Unsubscribes and removes the entry. Safe to call more than once; never throws. */
    stop(): void {
        if (this.state === 'stopped') return;
        const wasRegistered = this.state === 'registered';
        this.state = 'stopped';
        if (!wasRegistered) return;
        try {
            this.unsubscribe?.();
        } catch (error) {
            this.log.warn(`settings: unsubscribe failed: ${describeError(error)}`);
        }
        try {
            if (typeof this.handle?.remove === 'function') this.handle.remove();
            else this.menu?.unregister?.(MENU_ID);
            this.log.info('settings: entry removed from Mods Menu');
        } catch (error) {
            this.log.warn(`settings: removing the Mods Menu entry failed: ${describeError(error)}`);
        }
        this.unsubscribe = undefined;
        this.handle = undefined;
    }

    private register(menu: MenuApi): void {
        const label = `Mods Menu ${typeof menu.version === 'string' ? menu.version : '?'}`;
        try {
            const api = menu.api;
            if (!api || typeof api.has !== 'function' || !api.has('register') || typeof menu.register !== 'function') {
                this.useDefaults(`${label} has no register() (Mods Menu 1.0.0 or later is needed)`, 'warn');
                return;
            }
            const result = menu.register(menuDescriptor(this.version));
            this.reportList('issue', result?.issues);
            this.reportList('warning', result?.warnings);
            if (!result || result.ok !== true || !result.settings) {
                this.useDefaults(`${label} refused the entry`, 'warn');
                return;
            }
            this.menu = menu;
            this.handle = result.settings;
            this.state = 'registered';
            const initial = this.apply(result.settings.get(), false);
            const unsubscribe = result.settings.subscribe((values) => this.applyGuarded(values));
            this.log.info(`settings: registered with ${label} (API ${String(api.version ?? '?')}): ${describeSettings(initial)}`);
            if (typeof unsubscribe === 'function') this.unsubscribe = unsubscribe as () => void;
            else this.log.warn('settings: subscribe() returned no unsubscribe function');
        } catch (error) {
            const registered = this.state === 'registered';
            this.useDefaults(`registering with ${label} failed (${describeError(error)})`, 'error');
            if (registered) this.removeQuietly(menu);
        }
    }

    /** Takes a half-made entry off the menu after a failed registration. */
    private removeQuietly(menu: MenuApi): void {
        try {
            menu.unregister?.(MENU_ID);
        } catch {
            // Already logged as a failed registration; the entry stays until the next start.
        }
        this.handle = undefined;
    }

    private applyGuarded(values: unknown): void {
        if (this.state !== 'registered') return;
        try {
            this.apply(values, true);
        } catch (error) {
            this.log.error(`settings: applying a change failed: ${describeError(error)}`);
        }
    }

    /** Reads values, logs what changed or was rejected, and tells the mod when anything changed. */
    private apply(values: unknown, logChanges: boolean): ModSettings {
        const { settings, rejected } = readSettings(values, this.settings);
        for (const message of rejected) this.log.warn(`settings: ${message}`);
        const changes = diffSettings(this.settings, settings);
        this.settings = settings;
        if (changes.length > 0) {
            if (logChanges) this.log.info(`settings changed: ${changes.join(', ')}`);
            this.onChange(this.current());
        }
        return settings;
    }

    private useDefaults(reason: string, level: 'info' | 'warn' | 'error'): void {
        this.state = 'defaults';
        this.log[level](`settings: ${reason}; using defaults (${describeSettings(this.settings)})`);
    }

    private reportList(kind: string, items: MenuIssue[] | undefined): void {
        if (!Array.isArray(items)) return;
        for (const item of items.slice(0, MAX_REPORTED)) {
            const where = item?.path ? `${item.path}: ` : '';
            this.log.warn(`settings: Mods Menu ${kind}: ${where}${item?.message ?? String(item)}`);
        }
        if (items.length > MAX_REPORTED) this.log.warn(`settings: ${items.length - MAX_REPORTED} more Mods Menu ${kind}(s) not shown`);
    }
}
