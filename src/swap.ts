// Stages 2 and 3: the moveset swap and the look swap.
//
// One Swapper copies one part of the source weapon config onto the target weapon config, in memory
// only: the moveset (abilities, combos and damage mapping, Stage 2) or the look (Display Data,
// Stage 3). stop() puts the original values back. Each tick checks the target still carries the swap, and re-applies it if the game
// reloaded the config (for example after a map change).
//
// The game grants a weapon's abilities when the weapon is put in a slot (pickup or save load), and
// moving a weapon between slots from the mod mixes up abilities (Stage 2 round 3). So the mod never
// touches slots: a change reaches a weapon the player already has only after the save is reloaded,
// and the log says so.

import { GameAdapter, SwapEditor, SwapPart } from './game';
import { describeError, Logger } from './logger';
import { shortName } from './names';

export interface SwapRule {
    /** Asset name of the weapon config that gets the new moveset or look. */
    target: string;
    /** Asset name of the weapon config the moveset or look comes from. */
    source: string;
}

/** Stage 2 hardcoded rule: the Wooden Sanguine gets the Prologue final fight HeiMoShang moveset. */
export const DEFAULT_SWAP: SwapRule = {
    target: 'Weapon_Hun_WoodenSword',
    source: 'Weapon_Hun_HeiMoShang_Prologue',
};

/** Stage 3 hardcoded rule: the Wooden Sanguine looks like the Prologue final fight Sanguine. */
export const DEFAULT_LOOK: SwapRule = DEFAULT_SWAP;

/** Log wording for each part. */
interface PartText {
    /** First word of the log lines, e.g. "swap applied". */
    name: string;
    /** "X now uses Y" / "X now looks like Y". */
    relation: string;
    /** "restored original moveset" / "reload your save to get the new look". */
    noun: string;
    /** The field the "did not take effect" check looks at. */
    checkedField: string;
    /** Log the target's own value once, before the first copy (to compare looks in the log). */
    logOriginal: boolean;
}

const PART_TEXT: Record<SwapPart, PartText> = {
    moveset: { name: 'swap', relation: 'now uses', noun: 'moveset', checkedField: 'Equip Abilities', logOriginal: false },
    look: { name: 'appearance', relation: 'now looks like', noun: 'look', checkedField: 'Display Data', logOriginal: true },
    passive: {
        name: 'reborn passive test',
        relation: 'now has the passives of',
        noun: 'passives',
        checkedField: 'Equip Passive Abilities',
        logOriginal: true,
    },
};

export type SwapState = 'waiting' | 'active' | 'disabled' | 'failed' | 'stopped';

export class Swapper {
    private state: SwapState = 'waiting';
    private targetPath = '';
    private appliedCount = 0;
    private lastError = '';
    /** The target's fingerprint before the first change, to check the restore. */
    private originalPrint = '';
    /** Set by enable(), so the next apply says why it happened. */
    private enabledAgain = false;

    constructor(
        private readonly game: Pick<GameAdapter, 'isRegistryReady'> & SwapEditor,
        private readonly log: Logger,
        private readonly rule: SwapRule = DEFAULT_SWAP,
        private readonly part: SwapPart = 'moveset',
    ) {}

    private get text(): PartText {
        return PART_TEXT[this.part];
    }

    getState(): SwapState {
        return this.state;
    }

    /** Applies or re-applies the swap when needed. Never throws. */
    tick(): void {
        if (this.state === 'failed' || this.state === 'stopped' || this.state === 'disabled') return;
        try {
            this.step();
            this.lastError = '';
        } catch (error) {
            const message = `${this.text.name} failed: ${describeError(error)}`;
            if (message !== this.lastError) this.log.error(message);
            this.lastError = message;
        }
    }

    /**
     * Restores the target's original moveset or look and stays off for good (hot reload, mod disabled).
     * Safe to call more than once. A weapon already in a slot keeps the swapped abilities until the
     * save is reloaded.
     */
    async stop(): Promise<void> {
        if (this.state === 'stopped') return;
        // Turned off in the settings: the original is already back.
        if (this.state !== 'disabled') this.restore();
        this.state = 'stopped';
    }

    /**
     * Turned off in the settings: restores the original like stop(), but enable() can turn it on
     * again. Does nothing when already off, stopped or failed.
     */
    disable(): void {
        if (this.state === 'disabled' || this.state === 'stopped' || this.state === 'failed') return;
        this.restore();
        this.state = 'disabled';
    }

    /** Turned on again in the settings: the next tick applies the swap. */
    enable(): void {
        if (this.state !== 'disabled') return;
        this.state = 'waiting';
        this.enabledAgain = true;
    }

    private restore(): void {
        try {
            if (this.appliedCount === 0 || !this.game.hasOriginal(this.targetPath, this.part)) return;
            const result = this.game.restoreOriginal(this.targetPath, this.part);
            this.logFailures('restore', result.failed);
            this.log.info(`restored original ${this.text.noun} on ${shortName(this.targetPath)} (${result.copied.length} field(s))`);
            if (this.game.fingerprint(this.targetPath, this.part) !== this.originalPrint) {
                this.log.error(
                    `restored ${this.text.noun} of ${shortName(this.targetPath)} does not match its original. ` +
                        'Quit the game without saving.',
                );
            }
            this.reportSlot('original');
        } catch (error) {
            this.log.error(`restore failed: ${describeError(error)}`);
        }
    }

    private step(): void {
        if (!this.game.isRegistryReady()) return;

        const sourcePath = this.game.loadWeaponConfig(this.rule.source);
        const targetPath = this.game.loadWeaponConfig(this.rule.target);
        if (!sourcePath || !targetPath) {
            const missing = [!sourcePath && `source ${this.rule.source}`, !targetPath && `target ${this.rule.target}`]
                .filter(Boolean)
                .join(', ');
            this.log.error(`${this.text.name} disabled: weapon config not found (${missing})`);
            this.state = 'failed';
            return;
        }
        this.targetPath = targetPath;

        const wanted = this.game.fingerprint(sourcePath, this.part);
        if (this.game.fingerprint(targetPath, this.part) === wanted) {
            this.state = 'active';
            return;
        }

        if (!this.game.hasOriginal(targetPath, this.part)) {
            if (this.text.logOriginal) {
                this.log.info(`${this.text.name}: original ${this.text.noun} of ${shortName(targetPath)}: ${this.game.summary(targetPath, this.part)}`);
            }
            try {
                this.game.saveOriginal(targetPath, this.part);
            } catch (error) {
                this.log.error(`${this.text.name} not applied: ${describeError(error)}. ${shortName(targetPath)} is left unchanged.`);
                this.state = 'failed';
                return;
            }
            this.originalPrint = this.game.fingerprint(targetPath, this.part);
        }
        const result = this.game.copyFields(sourcePath, targetPath, this.part);
        this.logFailures(this.text.name, result.failed);

        if (this.game.fingerprint(targetPath, this.part) !== wanted) {
            this.log.error(
                `${this.text.name} did not take effect: ${shortName(targetPath)} still has its own ${this.text.checkedField} after the copy. ` +
                    `Restoring the original and disabling the ${this.text.noun} swap.`,
            );
            this.logFailures('restore', this.game.restoreOriginal(targetPath, this.part).failed);
            this.state = 'failed';
            return;
        }

        this.appliedCount++;
        this.state = 'active';
        const verb =
            this.appliedCount === 1 ? 'applied' : this.enabledAgain ? 're-applied (turned on in the settings)' : 're-applied (target config was reloaded)';
        this.enabledAgain = false;
        this.log.info(
            `${this.text.name} ${verb}: ${shortName(targetPath)} ${this.text.relation} ${shortName(sourcePath)} ` +
                `(${result.copied.length} field(s), ${this.game.summary(targetPath, this.part)})`,
        );
        this.reportSlot('new');
    }

    /** Says whether the change already reaches the weapon or needs a save reload. Never touches slots. */
    private reportSlot(which: 'new' | 'original'): void {
        const name = shortName(this.targetPath);
        let inSlot: boolean;
        try {
            inSlot = this.game.isInSlot(this.targetPath);
        } catch (error) {
            this.log.warn(`could not check whether ${name} is in a slot (${describeError(error)}); reload your save (without saving) to be sure`);
            return;
        }
        if (inSlot) {
            this.log.warn(`${name} is already in a slot: reload your save (without saving first) to get the ${which} ${this.text.noun}`);
        } else {
            this.log.info(`${name} is not in a slot: the game grants the ${which} ${this.text.noun} when it is picked up or a save loads`);
        }
    }

    private logFailures(what: string, failed: string[]): void {
        for (const failure of failed) this.log.warn(`${what}: could not copy ${failure}`);
    }
}
