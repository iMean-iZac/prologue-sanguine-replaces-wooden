// Stage 4 step 1: read-only damage probe.
//
// Logs the damage numbers of the Wooden Sanguine, the Prologue Sanguine and the default Sanguine so
// the tuning (step 2) can be decided from real values. Nothing in the game is changed.
//
// - Config numbers (attack multipliers, attack types, quality) are logged once, as soon as the asset
//   registry is ready. mod.ts runs this before the swaps on the same tick, so the Wooden Sanguine's
//   numbers are its own (the log says "original" or "swapped" to be sure).
// - Weapon power (the game's GetWeaponPower, which needs the player) is logged when the player
//   appears and again after each map change.

import { DamageReader, DamageSnapshot, GameAdapter, SwapEditor } from './game';
import { describeError, Logger } from './logger';
import { shortName } from './names';

/** Configs compared by the probe: the target, the moveset source and the default Sanguine. */
export const DAMAGE_CONFIGS = ['Weapon_Hun_WoodenSword', 'Weapon_Hun_HeiMoShang_Prologue', 'Weapon_Hun_Tang'];

type Game = Pick<GameAdapter, 'isRegistryReady'> & Pick<SwapEditor, 'loadWeaponConfig' | 'hasOriginal'> & DamageReader;

/** "Tag=value" pairs, sorted by tag so two configs are easy to compare. */
export function formatPairs(pairs: [string, number | string][]): string[] {
    return [...pairs]
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .map(([tag, value]) => `${tag}=${typeof value === 'number' ? formatNumber(value) : value}`);
}

export function formatNumber(value: number): string {
    return Number.isInteger(value) ? String(value) : value.toFixed(3).replace(/0+$/, '');
}

export class DamageProbe {
    private paths: string[] | null = null;
    private lastPowerMap: string | null = null;
    private lastError = '';

    constructor(
        private readonly game: Game,
        private readonly log: Logger,
        private readonly names: readonly string[] = DAMAGE_CONFIGS,
    ) {}

    /** Never throws: an error is logged once until the step succeeds again. */
    tick(): void {
        try {
            if (this.paths === null) this.logConfigs();
            else this.logPower();
            this.lastError = '';
        } catch (error) {
            const message = `damage probe failed: ${describeError(error)}`;
            if (message !== this.lastError) this.log.error(message);
            this.lastError = message;
        }
    }

    private logConfigs(): void {
        if (!this.game.isRegistryReady()) return;
        const paths: string[] = [];
        for (const name of this.names) {
            const path = this.game.loadWeaponConfig(name);
            if (!path) {
                this.log.warn(`damage[${name}]: weapon config not found`);
                continue;
            }
            paths.push(path);
            const state = this.game.hasOriginal(path, 'moveset') ? 'swapped' : 'original';
            this.logSnapshot(this.game.readDamage(path, false), state);
        }
        this.paths = paths;
    }

    private logSnapshot(d: DamageSnapshot, state: string): void {
        const label = `damage[${shortName(d.path)}]`;
        const quality = d.quality === null ? '?' : formatNumber(d.quality);
        const shachi = d.shachiQuality === null ? '?' : formatNumber(d.shachiQuality);
        this.log.info(`${label} (${state}) quality=${quality} shachiQuality=${shachi}`);
        this.log.list('info', `${label} Weapon Attack Multipliers`, formatPairs(d.multipliers));
        this.log.list('info', `${label} Weapon Attack Multipliers Normalized`, formatPairs(d.normalized));
        this.log.list('info', `${label} Attack Type Mapping`, formatPairs(d.attackTypes));
        for (const error of d.errors) this.log.warn(`${label} ${error}`);
    }

    private logPower(): void {
        const map = this.game.pawnMap();
        if (map === null || map === this.lastPowerMap) return;
        this.lastPowerMap = map;
        const parts: string[] = [];
        for (const path of this.paths ?? []) {
            const d = this.game.readDamage(path, true);
            const name = shortName(path);
            if (d.power) parts.push(`${name}=${formatNumber(d.power.power)} (shachi ${formatNumber(d.power.shachi)})`);
            else parts.push(`${name}=?`);
            for (const error of d.errors.filter((e) => e.startsWith('GetWeaponPower'))) this.log.warn(`damage[${name}] ${error}`);
        }
        this.log.info(`weapon power on ${map}: ${parts.join(', ') || 'no configs'}`);
    }
}
