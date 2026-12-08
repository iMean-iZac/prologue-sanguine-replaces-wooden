import { beforeEach, describe, expect, it } from 'vitest';
import { DamageSnapshot } from '../src/game';
import { DAMAGE_CONFIGS, DamageProbe, formatNumber, formatPairs } from '../src/damage';
import { Logger } from '../src/logger';

const path = (name: string) => `/W/${name}.${name}`;

function snapshot(p: string, overrides: Partial<DamageSnapshot> = {}): DamageSnapshot {
    return {
        path: p,
        multipliers: [
            ['Attack.Light', 1.25],
            ['Attack.Heavy', 2],
        ],
        normalized: [['Attack.Light', 1]],
        attackTypes: [['Tag.B', 'Attack.Heavy']],
        quality: 1,
        shachiQuality: 0.5,
        power: null,
        errors: [],
        ...overrides,
    };
}

class FakeGame {
    registryReady = true;
    swapped = new Set<string>();
    missing = new Set<string>();
    map: string | null = null;
    power: Record<string, number> = {};
    reads: { path: string; withPower: boolean }[] = [];
    throwOn: string | null = null;
    isRegistryReady(): boolean {
        return this.registryReady;
    }
    loadWeaponConfig(name: string): string | null {
        if (this.throwOn === 'load') throw new Error('load boom');
        return this.missing.has(name) ? null : path(name);
    }
    hasOriginal(p: string): boolean {
        return this.swapped.has(p);
    }
    readDamage(p: string, withPower: boolean): DamageSnapshot {
        this.reads.push({ path: p, withPower });
        if (!withPower) return snapshot(p);
        if (p in this.power) return snapshot(p, { power: { power: this.power[p], shachi: 3 } });
        return snapshot(p, { errors: ['GetWeaponPower: Error: no player pawn', 'QualityMultiplier: not a number'] });
    }
    pawnMap(): string | null {
        return this.map;
    }
}

let game: FakeGame;
let out: string[];
let log: Logger;
let probe: DamageProbe;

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
    probe = new DamageProbe(game, log);
});

describe('formatting', () => {
    it('sorts pairs by tag and trims numbers', () => {
        expect(formatPairs([['B', 2], ['A', 1.5], ['C', 'Attack.X']])).toEqual(['A=1.5', 'B=2', 'C=Attack.X']);
        expect(formatPairs([['A', 1], ['A', 2]])).toEqual(['A=1', 'A=2']);
        expect(formatNumber(0.3333333)).toBe('0.333');
        expect(formatNumber(3)).toBe('3');
    });
});

describe('DamageProbe', () => {
    it('compares the Wooden, Prologue and default Sanguine', () => {
        expect(DAMAGE_CONFIGS).toEqual(['Weapon_Hun_WoodenSword', 'Weapon_Hun_HeiMoShang_Prologue', 'Weapon_Hun_Tang']);
    });

    it('waits for the asset registry', () => {
        game.registryReady = false;
        expect(run(3)).toEqual([]);
    });

    it('logs each config once, marked original or swapped', () => {
        game.swapped.add(path('Weapon_Hun_Tang'));
        const lines = run();
        expect(lines.slice(0, 4)).toEqual([
            '[INFO] damage[Weapon_Hun_WoodenSword] (original) quality=1 shachiQuality=0.5',
            '[INFO] damage[Weapon_Hun_WoodenSword] Weapon Attack Multipliers (2): Attack.Heavy=2, Attack.Light=1.25',
            '[INFO] damage[Weapon_Hun_WoodenSword] Weapon Attack Multipliers Normalized (1): Attack.Light=1',
            '[INFO] damage[Weapon_Hun_WoodenSword] Attack Type Mapping (1): Tag.B=Attack.Heavy',
        ]);
        expect(lines).toContain('[INFO] damage[Weapon_Hun_Tang] (swapped) quality=1 shachiQuality=0.5');
        expect(lines).toHaveLength(12);
        expect(run(3)).toEqual([]);
        expect(game.reads.filter((r) => !r.withPower)).toHaveLength(3);
    });

    it('warns about missing configs and unreadable values', () => {
        game.missing.add('Weapon_Hun_Tang');
        game.readDamage = (p: string) => snapshot(p, { quality: null, shachiQuality: null, errors: ['QualityMultiplier: not a number (undefined)'] });
        const lines = run();
        expect(lines).toContain('[WARN] damage[Weapon_Hun_Tang]: weapon config not found');
        expect(lines).toContain('[INFO] damage[Weapon_Hun_WoodenSword] (original) quality=? shachiQuality=?');
        expect(lines).toContain('[WARN] damage[Weapon_Hun_WoodenSword] QualityMultiplier: not a number (undefined)');
    });

    it('logs weapon power when the player appears and after each map change', () => {
        run();
        expect(run(2)).toEqual([]); // no player yet
        game.map = 'PBZ_Xigu_WP';
        game.power = { [path('Weapon_Hun_WoodenSword')]: 120, [path('Weapon_Hun_HeiMoShang_Prologue')]: 150.5, [path('Weapon_Hun_Tang')]: 100 };
        expect(run()).toEqual([
            '[INFO] weapon power on PBZ_Xigu_WP: Weapon_Hun_WoodenSword=120 (shachi 3), Weapon_Hun_HeiMoShang_Prologue=150.5 (shachi 3), Weapon_Hun_Tang=100 (shachi 3)',
        ]);
        expect(run(2)).toEqual([]);
        game.map = 'Other';
        expect(run()).toHaveLength(1);
    });

    it('logs only the power error when power cannot be read', () => {
        game.missing.add('Weapon_Hun_HeiMoShang_Prologue');
        game.missing.add('Weapon_Hun_Tang');
        run();
        game.map = 'M';
        expect(run()).toEqual([
            '[WARN] damage[Weapon_Hun_WoodenSword] GetWeaponPower: Error: no player pawn',
            '[INFO] weapon power on M: Weapon_Hun_WoodenSword=?',
        ]);
    });

    it('says so when no config was found', () => {
        game.missing = new Set(DAMAGE_CONFIGS);
        run();
        game.map = 'M';
        expect(run()).toEqual(['[INFO] weapon power on M: no configs']);
    });

    it('logs an error once and retries', () => {
        game.throwOn = 'load';
        expect(run(3)).toEqual(['[ERROR] damage probe failed: Error: load boom']);
        game.throwOn = null;
        expect(run()[0]).toContain('damage[Weapon_Hun_WoodenSword] (original)');
    });
});
