import { describe, expect, it } from 'vitest';
import {
    activeParts,
    activeScale,
    DEFAULT_SETTINGS,
    describeSettings,
    diffSettings,
    MENU_ID,
    MENU_REQUIRES,
    menuDescriptor,
    parseNumber,
    parseToggle,
    readSettings,
} from '../src/settings';

describe('settings', () => {
    it('defaults to v1.0: moveset and look on', () => {
        expect(DEFAULT_SETTINGS).toEqual({ enabled: true, look: true, damageScale: 1, rebornPassive: false });
        expect(activeParts(DEFAULT_SETTINGS)).toEqual({ moveset: true, look: true, passive: false });
        expect(activeScale(DEFAULT_SETTINGS)).toBe(1);
    });

    it('turns the look off with Enabled, whatever Look says', () => {
        expect(activeParts({ enabled: false, look: true, damageScale: 1, rebornPassive: false })).toEqual({ moveset: false, look: false, passive: false });
        expect(activeParts({ enabled: true, look: false, damageScale: 1, rebornPassive: false })).toEqual({ moveset: true, look: false, passive: false });
        expect(activeParts({ enabled: true, look: true, damageScale: 1, rebornPassive: true })).toEqual({ moveset: true, look: true, passive: true });
        expect(activeParts({ enabled: false, look: true, damageScale: 1, rebornPassive: true })).toEqual({ moveset: false, look: false, passive: false });
    });

    it('reads the test toggle, and a missing one silently keeps the current value', () => {
        const current = { ...DEFAULT_SETTINGS };
        expect(readSettings({ Enabled: 'On', Look: 'On', DamageScale: 1, RebornPassiveTest: 'On' }, current)).toEqual({
            settings: { ...current, rebornPassive: true },
            rejected: [],
        });
        expect(readSettings({ Enabled: 'On', Look: 'On', DamageScale: 1 }, current)).toEqual({ settings: current, rejected: [] });
    });

    it('uses the damage scale only while enabled', () => {
        expect(activeScale({ enabled: true, look: true, damageScale: 0.75, rebornPassive: false })).toBe(0.75);
        expect(activeScale({ enabled: false, look: true, damageScale: 0.75, rebornPassive: false })).toBe(1);
    });

    it('describes and diffs settings with their menu keys', () => {
        expect(describeSettings({ enabled: true, look: false, damageScale: 0.75, rebornPassive: false })).toBe('Enabled=true Look=false DamageScale=0.75 RebornPassiveTest=false');
        expect(diffSettings(DEFAULT_SETTINGS, { enabled: true, look: false, damageScale: 1, rebornPassive: false })).toEqual(['Look true -> false']);
        expect(diffSettings(DEFAULT_SETTINGS, { ...DEFAULT_SETTINGS, damageScale: 0.75, rebornPassive: false })).toEqual(['DamageScale 1.00 -> 0.75']);
        expect(diffSettings(DEFAULT_SETTINGS, DEFAULT_SETTINGS)).toEqual([]);
    });

    it.each([
        [true, true],
        [false, false],
        ['On', true],
        [' off ', false],
        ['TRUE', true],
        ['0', false],
        ['yes', true],
        ['no', false],
        ['maybe', null],
        [1, null],
        [null, null],
        [undefined, null],
    ])('parseToggle(%j) is %j', (value, expected) => {
        expect(parseToggle(value)).toBe(expected);
    });

    it.each([
        [0.75, 0.75],
        ['1.25', 1.25],
        [' 0.5 ', 0.5],
        [1, 1],
        ['', null],
        ['abc', null],
        [Number.NaN, null],
        [Number.POSITIVE_INFINITY, null],
        [true, null],
        [null, null],
    ])('parseNumber(%j) is %j', (value, expected) => {
        expect(parseNumber(value)).toBe(expected);
    });

    it('reads every value from an object by menu key', () => {
        expect(readSettings({ Enabled: false, Look: 'Off', DamageScale: 0.75 }, DEFAULT_SETTINGS)).toEqual({
            settings: { enabled: false, look: false, damageScale: 0.75, rebornPassive: false },
            rejected: [],
        });
        // The file keeps plain numbers; a hand-edited text number counts too.
        expect(readSettings({ Enabled: true, Look: true, DamageScale: '1.3' }, DEFAULT_SETTINGS).settings.damageScale).toBe(1.3);
    });

    it('keeps the current value for a missing or invalid one, and says so', () => {
        const current = { enabled: false, look: true, damageScale: 0.75, rebornPassive: false };
        expect(readSettings({ Enabled: 'abc', DamageScale: 'big' }, current)).toEqual({
            settings: current,
            rejected: [
                'Enabled="abc" is not On or Off; keeping false',
                'Look is missing; keeping true',
                'DamageScale="big" is not a number; keeping 0.75',
            ],
        });
        expect(readSettings({ Enabled: true, Look: true }, current).rejected).toEqual(['DamageScale is missing; keeping 0.75']);
    });

    it('clamps a damage scale outside the slider range, and says so', () => {
        expect(readSettings({ Enabled: true, Look: true, DamageScale: 3 }, DEFAULT_SETTINGS)).toEqual({
            settings: { enabled: true, look: true, damageScale: 1.5, rebornPassive: false },
            rejected: ['DamageScale=3 is outside 0.50 to 1.50; using 1.50'],
        });
        expect(readSettings({ Enabled: true, Look: true, DamageScale: 0.1 }, DEFAULT_SETTINGS)).toEqual({
            settings: { enabled: true, look: true, damageScale: 0.5, rebornPassive: false },
            rejected: ['DamageScale=0.1 is outside 0.50 to 1.50; using 0.50'],
        });
        expect(readSettings({ Enabled: true, Look: true, DamageScale: 1.5 }, DEFAULT_SETTINGS).rejected).toEqual([]);
    });

    it('rejects values that are not an object', () => {
        expect(readSettings(null, DEFAULT_SETTINGS).rejected).toEqual(['values are null, not an object']);
        expect(readSettings('x', DEFAULT_SETTINGS)).toEqual({ settings: DEFAULT_SETTINGS, rejected: ['values are string, not an object'] });
    });

    it('describes the Mods Menu entry', () => {
        const d = menuDescriptor('1.1.0') as { settings: Record<string, unknown>[] } & Record<string, unknown>;
        expect(d.id).toBe(MENU_ID);
        expect(MENU_ID).toMatch(/^[A-Za-z][A-Za-z0-9_]*$/);
        expect(d.version).toBe('1.1.0');
        expect(d.requires).toEqual([...MENU_REQUIRES]);
        expect(d.settings.map((s) => [s.key, s.type, s.default, s.apply])).toEqual([
            ['Enabled', 'toggle', true, 'load'],
            ['Look', 'toggle', true, 'load'],
            ['DamageScale', 'number', 1, 'now'],
            ['RebornPassiveTest', 'toggle', false, 'load'],
        ]);
        expect(d.settings[3].enabledWhen).toEqual({ key: 'Enabled', equals: true });
        expect(String(d.settings[3].help)).toContain('GA_HeiMoShang_RebornPassive');
        expect(d.settings[1].enabledWhen).toEqual({ key: 'Enabled', equals: true });
        expect(String(d.settings[2].help)).toContain('no reload needed');
        expect(String(d.settings[2].help)).not.toMatch(/Reload your save/);
        expect(d.settings[2]).toMatchObject({ min: 0.5, max: 1.5, step: 0.05, prefix: 'x', enabledWhen: { key: 'Enabled', equals: true } });
        // Mods Menu caps: title and label 80, description 300, help 400; no < or > in texts.
        expect(String(d.title).length).toBeLessThanOrEqual(80);
        expect(String(d.description).length).toBeLessThanOrEqual(300);
        for (const s of d.settings) {
            expect(String(s.label).length).toBeLessThanOrEqual(80);
            expect(String(s.help).length).toBeLessThanOrEqual(400);
        }
        expect(JSON.stringify(d)).not.toMatch(/[<>]/);
    });
});
