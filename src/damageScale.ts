// v1.1.0 menu stage 3: the Damage scale setting.
//
// Multiplies the Wooden Sanguine's own damage multipliers (both maps) by the scale, in memory only.
// The values are always computed from the originals saved before the first change, so changing the
// scale several times never compounds. x1.00 (and Enabled off, and stop()) writes the originals back.
// Each tick checks the config still has the scaled values and writes them again if the game reloaded it.
//
// The game reads the multipliers on every hit (menu stage 3 round 1: x0.75 gave 75 % before any reload),
// so a change takes effect on the next hit, slot or not. The mod never touches slots.

import { formatPairs } from './damage';
import { DamageEditor, GameAdapter, MULTIPLIER_FIELDS, MultiplierValues, SwapEditor } from './game';
import { describeError, Logger } from './logger';
import { shortName } from './names';

/** The weapon config whose damage is scaled. */
export const DAMAGE_TARGET = 'Weapon_Hun_WoodenSword';

/** Relative tolerance when comparing values: the game stores them as 32-bit floats. */
const TOLERANCE = 1e-5;

type Game = Pick<GameAdapter, 'isRegistryReady'> & Pick<SwapEditor, 'loadWeaponConfig'> & DamageEditor;

export type ScaleState = 'waiting' | 'ready' | 'failed' | 'stopped';

/** "x0.75". */
export function formatScale(scale: number): string {
    return `x${scale.toFixed(2)}`;
}

/** Every value multiplied by the scale, rounded to 6 decimals (0.8 x 0.75 is 0.6, not 0.6000000000000001). */
export function scaleValues(values: MultiplierValues, scale: number): MultiplierValues {
    const result = {} as MultiplierValues;
    for (const field of MULTIPLIER_FIELDS) {
        result[field] = values[field].map(([tag, value]) => [tag, Math.round(value * scale * 1e6) / 1e6]);
    }
    return result;
}

/** True when both have the same tags with the same values (within float precision). */
export function sameValues(a: MultiplierValues, b: MultiplierValues): boolean {
    return MULTIPLIER_FIELDS.every((field) => {
        if (a[field].length !== b[field].length) return false;
        const other = new Map(b[field]);
        return a[field].every(([tag, value]) => {
            const wanted = other.get(tag);
            return wanted !== undefined && Math.abs(value - wanted) <= TOLERANCE * Math.max(1, Math.abs(wanted));
        });
    });
}

/** "Weapon Attack Multipliers AngerDamage=0.6, PhysicalDamage=0.6; Normalized ...", for the log. */
export function describeValues(values: MultiplierValues): string {
    const [main, normalized] = MULTIPLIER_FIELDS;
    const pairs = (field: (typeof MULTIPLIER_FIELDS)[number]) => formatPairs(values[field]).join(', ') || 'none';
    return `${main} ${pairs(main)}; Normalized ${pairs(normalized)}`;
}

function copyValues(values: MultiplierValues): MultiplierValues {
    const result = {} as MultiplierValues;
    for (const field of MULTIPLIER_FIELDS) result[field] = values[field].map(([tag, value]) => [tag, value]);
    return result;
}

export class DamageScaler {
    private state: ScaleState = 'waiting';
    private scale = 1;
    private targetPath = '';
    /** The target's own values, saved before the first change. */
    private originals: MultiplierValues | null = null;
    /** The scale the target holds now, as written by this class (1 when untouched or restored). */
    private written = 1;
    private lastError = '';

    constructor(
        private readonly game: Game,
        private readonly log: Logger,
        private readonly target: string = DAMAGE_TARGET,
    ) {}

    getState(): ScaleState {
        return this.state;
    }

    getScale(): number {
        return this.scale;
    }

    /** The scale to use from the next tick on (1 restores the originals). */
    setScale(scale: number): void {
        this.scale = scale;
    }

    /** Writes the wanted values when the target doesn't have them. Never throws. */
    tick(): void {
        if (this.state === 'failed' || this.state === 'stopped') return;
        try {
            this.step();
            this.lastError = '';
        } catch (error) {
            const message = `damage scale failed: ${describeError(error)}`;
            if (message !== this.lastError) this.log.error(message);
            this.lastError = message;
        }
    }

    /** Writes the originals back and stays off for good (hot reload, mod disabled). Never throws. */
    stop(): void {
        if (this.state === 'stopped') return;
        const wasChanged = this.written !== 1 && this.originals !== null;
        this.state = 'stopped';
        if (!wasChanged || !this.originals) return;
        try {
            const failed = this.game.writeMultipliers(this.targetPath, this.originals);
            for (const failure of failed) this.log.warn(`damage scale restore: could not write ${failure}`);
            this.written = 1;
            this.log.info(`damage scale: restored the original multipliers of ${shortName(this.targetPath)}`);
        } catch (error) {
            this.log.error(`damage scale restore failed: ${describeError(error)}. Quit the game without saving.`);
        }
    }

    private step(): void {
        // Nothing to change and nothing to restore: don't touch the config at all (v1.0 behaviour).
        if (this.originals === null && this.scale === 1) return;
        if (!this.game.isRegistryReady()) return;

        const path = this.game.loadWeaponConfig(this.target);
        if (!path) {
            this.log.error(`damage scale disabled: weapon config not found (${this.target})`);
            this.state = 'failed';
            return;
        }
        this.targetPath = path;
        const name = shortName(path);
        const current = this.game.readMultipliers(path);
        if (this.originals === null) {
            this.originals = copyValues(current);
            this.log.info(`damage scale: original multipliers of ${name}: ${describeValues(this.originals)}`);
        }
        const wanted = this.scale === 1 ? this.originals : scaleValues(this.originals, this.scale);
        if (sameValues(current, wanted)) {
            this.state = 'ready';
            return;
        }

        const reloaded = this.written === this.scale && this.scale !== 1 && sameValues(current, this.originals);
        const failed = this.game.writeMultipliers(path, wanted);
        for (const failure of failed) this.log.warn(`damage scale: could not write ${failure}`);
        if (failed.length > 0 || !sameValues(this.game.readMultipliers(path), wanted)) {
            this.log.error(
                `damage scale ${formatScale(this.scale)} did not take effect on ${name}. ` +
                    'Writing the original multipliers back and turning the damage scale off.',
            );
            this.restoreAfterFailure(path);
            this.state = 'failed';
            return;
        }

        this.written = this.scale;
        this.state = 'ready';
        if (this.scale === 1) {
            this.log.info(`damage scale x1.00: restored the original multipliers of ${name}: ${describeValues(wanted)}`);
        } else {
            const verb = reloaded ? 're-applied (target config was reloaded)' : 'applied';
            this.log.info(`damage scale ${formatScale(this.scale)} ${verb} to ${name}: ${describeValues(wanted)}`);
        }
    }

    private restoreAfterFailure(path: string): void {
        if (!this.originals) return;
        try {
            const failed = this.game.writeMultipliers(path, this.originals);
            for (const failure of failed) this.log.warn(`damage scale restore: could not write ${failure}`);
            if (failed.length === 0 && sameValues(this.game.readMultipliers(path), this.originals)) {
                this.written = 1;
                this.log.info(`damage scale: ${shortName(path)} is back to its original multipliers`);
                return;
            }
        } catch (error) {
            this.log.warn(`damage scale restore: ${describeError(error)}`);
        }
        this.log.error(`could not write back the original multipliers of ${shortName(path)}. Quit the game without saving.`);
    }
}
