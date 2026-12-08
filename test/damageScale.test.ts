import { beforeEach, describe, expect, it } from 'vitest';
import { DamageScaler, describeValues, formatScale, sameValues, scaleValues } from '../src/damageScale';
import { MultiplierValues } from '../src/game';
import { Logger } from '../src/logger';

const TGT = '/W/WoodenSword/Weapon_Hun_WoodenSword.Weapon_Hun_WoodenSword';

/** The Wooden Sanguine's own values, as the in-game probe logged them. */
function woodenValues(): MultiplierValues {
    return {
        'Weapon Attack Multipliers': [
            ['PhysicalDamage', 0.8],
            ['AngerDamage', 0.8],
            ['DeflectDamage', 0],
        ],
        'Weapon Attack Multipliers Normalized': [
            ['PhysicalDamage', 1.12],
            ['AngerDamage', 0.8],
        ],
    };
}

/** What the game hands back after a write: the values stored as 32-bit floats. */
function asFloat32(values: MultiplierValues): MultiplierValues {
    const out = {} as MultiplierValues;
    for (const field of Object.keys(values) as (keyof MultiplierValues)[]) {
        out[field] = values[field].map(([tag, v]) => [tag, Math.fround(v)]);
    }
    return out;
}

class FakeDamageGame {
    registryReady = true;
    path: string | null = TGT;
    values: MultiplierValues = asFloat32(woodenValues());
    writeFails: string[] = [];
    /** When false, a write "succeeds" but the config keeps its values. */
    writeTakesEffect = true;
    /** Fails every write after the first n. */
    writesBeforeThrow = Number.POSITIVE_INFINITY;
    readThrows = false;
    inSlot: boolean | 'throw' = false;
    reads = 0;
    writes: MultiplierValues[] = [];

    isRegistryReady(): boolean {
        return this.registryReady;
    }
    loadWeaponConfig(): string | null {
        return this.path;
    }
    isInSlot(): boolean {
        if (this.inSlot === 'throw') throw new Error('slot boom');
        return this.inSlot;
    }
    readMultipliers(): MultiplierValues {
        this.reads++;
        if (this.readThrows) throw new Error('read boom');
        return this.values;
    }
    writeMultipliers(_path: string, values: MultiplierValues): string[] {
        if (this.writes.length >= this.writesBeforeThrow) throw new Error('write boom');
        this.writes.push(values);
        if (this.writeTakesEffect) this.values = asFloat32(values);
        return this.writeFails;
    }
    /** The game reloads the config from disk. */
    reload(): void {
        this.values = asFloat32(woodenValues());
    }
}

const ORIGINAL =
    '[INFO] damage scale: original multipliers of Weapon_Hun_WoodenSword: ' +
    'Weapon Attack Multipliers AngerDamage=0.8, DeflectDamage=0, PhysicalDamage=0.8; Normalized AngerDamage=0.8, PhysicalDamage=1.12';
const APPLIED_075 =
    '[INFO] damage scale x0.75 applied to Weapon_Hun_WoodenSword: ' +
    'Weapon Attack Multipliers AngerDamage=0.6, DeflectDamage=0, PhysicalDamage=0.6; Normalized AngerDamage=0.6, PhysicalDamage=0.84';
const RESTORED_X1 =
    '[INFO] damage scale x1.00: restored the original multipliers of Weapon_Hun_WoodenSword: ' +
    'Weapon Attack Multipliers AngerDamage=0.8, DeflectDamage=0, PhysicalDamage=0.8; Normalized AngerDamage=0.8, PhysicalDamage=1.12';
const STOP_RESTORED = '[INFO] damage scale: restored the original multipliers of Weapon_Hun_WoodenSword';

let game: FakeDamageGame;
let out: string[];
let log: Logger;
let scaler: DamageScaler;

function flush(): string[] {
    log.flush(Number.POSITIVE_INFINITY);
    const lines = out.map((l) => l.replace('[PBZMOD] t ', ''));
    out.length = 0;
    return lines;
}

function tick(): string[] {
    scaler.tick();
    return flush();
}

beforeEach(() => {
    game = new FakeDamageGame();
    out = [];
    log = new Logger('t', { log: (l) => out.push(l), error: (l) => out.push(l) });
    scaler = new DamageScaler(game, log);
});

describe('helpers', () => {
    it('formats the scale with two decimals', () => {
        expect(formatScale(0.75)).toBe('x0.75');
        expect(formatScale(1)).toBe('x1.00');
    });

    it('scales every value without float noise, Deflect stays 0', () => {
        expect(scaleValues(woodenValues(), 0.75)).toEqual({
            'Weapon Attack Multipliers': [
                ['PhysicalDamage', 0.6],
                ['AngerDamage', 0.6],
                ['DeflectDamage', 0],
            ],
            'Weapon Attack Multipliers Normalized': [
                ['PhysicalDamage', 0.84],
                ['AngerDamage', 0.6],
            ],
        });
        expect(scaleValues(woodenValues(), 1.25)['Weapon Attack Multipliers'][0]).toEqual(['PhysicalDamage', 1]);
    });

    it('compares values by tag, within 32-bit float precision', () => {
        expect(sameValues(asFloat32(woodenValues()), woodenValues())).toBe(true);
        const other = woodenValues();
        other['Weapon Attack Multipliers'][0] = ['PhysicalDamage', 0.6];
        expect(sameValues(other, woodenValues())).toBe(false);
        other['Weapon Attack Multipliers'] = other['Weapon Attack Multipliers'].slice(1);
        expect(sameValues(other, woodenValues())).toBe(false);
        const renamed = woodenValues();
        renamed['Weapon Attack Multipliers'][0] = ['Other', 0.8];
        expect(sameValues(renamed, woodenValues())).toBe(false);
    });

    it('describes empty maps as none', () => {
        expect(describeValues({ 'Weapon Attack Multipliers': [], 'Weapon Attack Multipliers Normalized': [] })).toBe(
            'Weapon Attack Multipliers none; Normalized none',
        );
    });
});

describe('DamageScaler', () => {
    it('does not touch the config at x1.00 (v1.0 behaviour)', () => {
        expect(tick()).toEqual([]);
        scaler.stop();
        expect(flush()).toEqual([]);
        expect(game.reads).toBe(0);
        expect(game.writes).toEqual([]);
        expect(scaler.getState()).toBe('stopped');
    });

    it('waits for the asset registry', () => {
        game.registryReady = false;
        scaler.setScale(0.75);
        expect(tick()).toEqual([]);
        expect(game.reads).toBe(0);
        expect(scaler.getState()).toBe('waiting');
    });

    it('applies a scale from the saved originals, once', () => {
        scaler.setScale(0.75);
        expect(scaler.getScale()).toBe(0.75);
        expect(tick()).toEqual([ORIGINAL, APPLIED_075]);
        expect(scaler.getState()).toBe('ready');
        expect(tick()).toEqual([]);
        expect(game.writes).toHaveLength(1);
    });

    it('never compounds: 0.75, 1.25, 0.75 are all computed from the originals', () => {
        scaler.setScale(0.75);
        tick();
        scaler.setScale(1.25);
        expect(tick()).toEqual([
            '[INFO] damage scale x1.25 applied to Weapon_Hun_WoodenSword: ' +
                'Weapon Attack Multipliers AngerDamage=1, DeflectDamage=0, PhysicalDamage=1; Normalized AngerDamage=1, PhysicalDamage=1.4',
        ]);
        scaler.setScale(0.75);
        expect(tick()).toEqual([APPLIED_075]);
        expect(game.writes[2]).toEqual(scaleValues(woodenValues(), 0.75));
    });

    it('writes the exact originals back at x1.00, and only once', () => {
        scaler.setScale(0.75);
        tick();
        scaler.setScale(1);
        expect(tick()).toEqual([RESTORED_X1]);
        expect(sameValues(game.values, woodenValues())).toBe(true);
        expect(tick()).toEqual([]);
        // Nothing left to restore on stop.
        scaler.stop();
        expect(flush()).toEqual([]);
        expect(game.writes).toHaveLength(2);
    });

    it('re-applies the scale when the game reloads the config', () => {
        scaler.setScale(0.75);
        tick();
        game.reload();
        expect(tick()).toEqual([APPLIED_075.replace('applied', 're-applied (target config was reloaded)')]);
    });

    it('never asks for a save reload, in a slot or not (the change is live)', () => {
        game.inSlot = true;
        scaler.setScale(0.75);
        const lines = tick();
        expect(lines).toEqual([ORIGINAL, APPLIED_075]);
        expect(lines.join('\n')).not.toMatch(/reload your save|in a slot/);
        scaler.setScale(1);
        expect(tick().join('\n')).not.toMatch(/reload your save|in a slot/);
    });

    it('restores the originals on stop, once', () => {
        scaler.setScale(0.75);
        tick();
        scaler.stop();
        expect(flush()).toEqual([STOP_RESTORED]);
        expect(sameValues(game.values, woodenValues())).toBe(true);
        scaler.stop();
        scaler.tick();
        expect(flush()).toEqual([]);
        expect(game.writes).toHaveLength(2);
    });

    it('logs a failed restore on stop', () => {
        scaler.setScale(0.75);
        tick();
        game.writesBeforeThrow = 1;
        scaler.stop();
        expect(flush()).toEqual(['[ERROR] damage scale restore failed: Error: write boom. Quit the game without saving.']);
    });

    it('warns about fields a stop restore could not write', () => {
        scaler.setScale(0.75);
        tick();
        game.writeFails = ['Weapon Attack Multipliers Normalized: Error: x'];
        scaler.stop();
        expect(flush()).toEqual([
            '[WARN] damage scale restore: could not write Weapon Attack Multipliers Normalized: Error: x',
            STOP_RESTORED,
        ]);
    });

    it('turns itself off when the weapon config is missing', () => {
        game.path = null;
        scaler.setScale(0.75);
        expect(tick()).toEqual(['[ERROR] damage scale disabled: weapon config not found (Weapon_Hun_WoodenSword)']);
        expect(scaler.getState()).toBe('failed');
        expect(tick()).toEqual([]);
    });

    it('logs a read error once and tries again', () => {
        game.readThrows = true;
        scaler.setScale(0.75);
        expect(tick()).toEqual(['[ERROR] damage scale failed: Error: read boom']);
        expect(tick()).toEqual([]);
        game.readThrows = false;
        expect(tick()).toEqual([ORIGINAL, APPLIED_075]);
    });

    it('writes the originals back and turns off when a field fails to write', () => {
        game.writeFails = ['Weapon Attack Multipliers: Error: property not found'];
        game.writeTakesEffect = false;
        scaler.setScale(0.75);
        expect(tick()).toEqual([
            ORIGINAL,
            '[WARN] damage scale: could not write Weapon Attack Multipliers: Error: property not found',
            '[ERROR] damage scale x0.75 did not take effect on Weapon_Hun_WoodenSword. Writing the original multipliers back and turning the damage scale off.',
            '[WARN] damage scale restore: could not write Weapon Attack Multipliers: Error: property not found',
            '[ERROR] could not write back the original multipliers of Weapon_Hun_WoodenSword. Quit the game without saving.',
        ]);
        expect(scaler.getState()).toBe('failed');
    });

    it('turns off with the weapon unchanged when the write does not take effect', () => {
        game.writeTakesEffect = false;
        scaler.setScale(0.75);
        expect(tick()).toEqual([
            ORIGINAL,
            '[ERROR] damage scale x0.75 did not take effect on Weapon_Hun_WoodenSword. Writing the original multipliers back and turning the damage scale off.',
            '[INFO] damage scale: Weapon_Hun_WoodenSword is back to its original multipliers',
        ]);
        expect(scaler.getState()).toBe('failed');
        // Already back to the originals: stop() writes nothing more.
        scaler.stop();
        expect(flush()).toEqual([]);
        expect(game.writes).toHaveLength(2);
    });

    it('reports a restore that throws after a failed write', () => {
        game.writeTakesEffect = false;
        game.writesBeforeThrow = 1;
        scaler.setScale(0.75);
        expect(tick()).toEqual([
            ORIGINAL,
            '[ERROR] damage scale x0.75 did not take effect on Weapon_Hun_WoodenSword. Writing the original multipliers back and turning the damage scale off.',
            '[WARN] damage scale restore: Error: write boom',
            '[ERROR] could not write back the original multipliers of Weapon_Hun_WoodenSword. Quit the game without saving.',
        ]);
    });
});
