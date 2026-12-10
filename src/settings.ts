// v1.1.0 menu stages 2 and 3: the mod's settings, independent of Mods Menu and of the game.
//
// Holds the defaults, turns the values Mods Menu hands over into checked settings, says which parts
// of the swap they turn on, and describes the Mods Menu entry. Without Mods Menu the defaults apply,
// which is exactly v1.0.

import { SwapPart } from './game';

export interface ModSettings {
    /** The whole mod: moveset and look. */
    enabled: boolean;
    /** The Prologue look. Only counts while enabled. */
    look: boolean;
    /** Multiplies the Wooden Sanguine's own damage multipliers. Only counts while enabled. */
    damageScale: number;
    /** Test (v1.2.0 stage 1): also give the Wooden Sanguine the Prologue's passives. Only counts while enabled. */
    rebornPassive: boolean;
}

export type SettingKey = keyof ModSettings;

export const DEFAULT_SETTINGS: Readonly<ModSettings> = Object.freeze({ enabled: true, look: true, damageScale: 1, rebornPassive: false });

/** Range of the Damage scale slider. */
export const DAMAGE_SCALE_RANGE = Object.freeze({ min: 0.5, max: 1.5, step: 0.05 });

/** The key each setting has in Mods Menu and in its settings file. */
export const MENU_KEYS: Readonly<Record<SettingKey, string>> = Object.freeze({
    enabled: 'Enabled',
    look: 'Look',
    damageScale: 'DamageScale',
    rebornPassive: 'RebornPassiveTest',
});

/** Mods Menu registration id: letters, digits and _ only, so the folder name can't be used. */
export const MENU_ID = 'PrologueSanguineReplacesWooden';

/** Mods Menu features the entry needs. An older menu refuses the registration and the defaults apply. */
export const MENU_REQUIRES = ['register', 'subscribe', 'enabledWhen', 'apply', 'unregister'] as const;

/** Which swap parts the settings turn on. */
export function activeParts(settings: ModSettings): Record<SwapPart, boolean> {
    return { moveset: settings.enabled, look: settings.enabled && settings.look, passive: settings.enabled && settings.rebornPassive };
}

/** The damage scale that applies: the setting while enabled, else 1 (the weapon's own damage). */
export function activeScale(settings: ModSettings): number {
    return settings.enabled ? settings.damageScale : 1;
}

function formatValue(value: boolean | number): string {
    return typeof value === 'number' ? value.toFixed(2) : String(value);
}

/** "Enabled=true Look=true DamageScale=1.00", for the log. */
export function describeSettings(settings: ModSettings): string {
    return (Object.keys(MENU_KEYS) as SettingKey[]).map((key) => `${MENU_KEYS[key]}=${formatValue(settings[key])}`).join(' ');
}

/** One "Key old -> new" entry per setting that differs. */
export function diffSettings(before: ModSettings, after: ModSettings): string[] {
    return (Object.keys(MENU_KEYS) as SettingKey[])
        .filter((key) => before[key] !== after[key])
        .map((key) => `${MENU_KEYS[key]} ${formatValue(before[key])} -> ${formatValue(after[key])}`);
}

/** A toggle value as Mods Menu or a hand-edited file may give it, or null when it is neither on nor off. */
export function parseToggle(value: unknown): boolean | null {
    if (typeof value === 'boolean') return value;
    if (typeof value === 'string') {
        const word = value.trim().toLowerCase();
        if (['on', 'true', '1', 'yes'].includes(word)) return true;
        if (['off', 'false', '0', 'no'].includes(word)) return false;
    }
    return null;
}

/** A number as Mods Menu or a hand-edited file may give it, or null when it is not a finite number. */
export function parseNumber(value: unknown): number | null {
    if (typeof value === 'number') return Number.isFinite(value) ? value : null;
    if (typeof value === 'string' && value.trim() !== '') {
        const parsed = Number(value.trim());
        return Number.isFinite(parsed) ? parsed : null;
    }
    return null;
}

export interface ReadResult {
    settings: ModSettings;
    /** One message per value that was missing or invalid and kept its current value. */
    rejected: string[];
}

/**
 * Reads the values Mods Menu hands over (an object by menu key). A missing or invalid value keeps
 * the current one, so a broken file never turns the mod off by accident.
 */
export function readSettings(values: unknown, current: ModSettings): ReadResult {
    const settings: ModSettings = { ...current };
    const rejected: string[] = [];
    if (typeof values !== 'object' || values === null) {
        return { settings, rejected: [`values are ${values === null ? 'null' : typeof values}, not an object`] };
    }
    const record = values as Record<string, unknown>;
    for (const key of Object.keys(MENU_KEYS) as SettingKey[]) {
        const name = MENU_KEYS[key];
        const raw = record[name];
        if (raw === undefined) {
            // The test toggle is new in a test build: a menu without it saved yet is normal.
            if (key === 'rebornPassive') continue;
            rejected.push(`${name} is missing; keeping ${formatValue(current[key])}`);
            continue;
        }
        if (key === 'damageScale') {
            const parsed = parseNumber(raw);
            if (parsed === null) {
                rejected.push(`${name}=${JSON.stringify(raw)} is not a number; keeping ${formatValue(current[key])}`);
                continue;
            }
            const { min, max } = DAMAGE_SCALE_RANGE;
            const clamped = Math.min(max, Math.max(min, Math.round(parsed * 1e4) / 1e4));
            if (clamped !== Math.round(parsed * 1e4) / 1e4) {
                rejected.push(`${name}=${JSON.stringify(raw)} is outside ${formatValue(min)} to ${formatValue(max)}; using ${formatValue(clamped)}`);
            }
            settings.damageScale = clamped;
            continue;
        }
        const parsed = parseToggle(raw);
        if (parsed === null) rejected.push(`${name}=${JSON.stringify(raw)} is not On or Off; keeping ${current[key]}`);
        else settings[key] = parsed;
    }
    return { settings, rejected };
}

const RELOAD = 'Reload your save without saving first to see a change.';

/** The Mods Menu entry (PBZModsMenu.register descriptor, API 5). */
export function menuDescriptor(version: string): Record<string, unknown> {
    return {
        id: MENU_ID,
        title: 'Prologue Sanguine Replaces Wooden Sanguine',
        description:
            "The Wooden Sanguine fights and looks like the Sanguine from the Prologue's final fight, " +
            'and keeps its own damage, which you can scale. Moves and look change when your save loads; damage changes right away.',
        version,
        requires: [...MENU_REQUIRES],
        settings: [
            {
                key: MENU_KEYS.enabled,
                type: 'toggle',
                label: 'Enabled',
                default: DEFAULT_SETTINGS.enabled,
                apply: 'load',
                help: `On: the Wooden Sanguine uses the Prologue Sanguine's moves. Off: it gets its own moves and look back. ${RELOAD}`,
            },
            {
                key: MENU_KEYS.look,
                type: 'toggle',
                label: 'Prologue look',
                default: DEFAULT_SETTINGS.look,
                apply: 'load',
                help: `On: the Prologue Sanguine's blade, scabbard and swing trail. Off: the wooden look with the Prologue moves. ${RELOAD}`,
                enabledWhen: { key: MENU_KEYS.enabled, equals: true },
                disabledReason: 'Turn Enabled on to change this.',
            },
            {
                key: MENU_KEYS.damageScale,
                type: 'number',
                label: 'Damage scale',
                min: DAMAGE_SCALE_RANGE.min,
                max: DAMAGE_SCALE_RANGE.max,
                step: DAMAGE_SCALE_RANGE.step,
                default: DEFAULT_SETTINGS.damageScale,
                prefix: 'x',
                apply: 'now',
                help:
                    "Multiplies the Wooden Sanguine's own damage multipliers (0.8). x1 is the v1.0 damage, x0.75 gives 0.6, x1.25 gives 1. " +
                    'Takes effect on your next hit, no reload needed.',
                enabledWhen: { key: MENU_KEYS.enabled, equals: true },
                disabledReason: 'Turn Enabled on to change this.',
            },
            {
                key: MENU_KEYS.rebornPassive,
                type: 'toggle',
                label: 'Reborn passive (test)',
                default: DEFAULT_SETTINGS.rebornPassive,
                apply: 'load',
                help: `Test build only. On: the Wooden Sanguine also gets the Prologue Sanguine's passive (GA_HeiMoShang_RebornPassive). ${RELOAD}`,
                enabledWhen: { key: MENU_KEYS.enabled, equals: true },
                disabledReason: 'Turn Enabled on to change this.',
            },
        ],
    };
}
