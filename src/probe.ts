// Stage 1: read-only probe.
//
// Logs which weapon config the player holds and what abilities it lists, and finds the
// HeiMoShang config in the asset registry. Nothing in the game is changed.
// It only logs when something changes, so loader.log isn't flooded.

import { CONFIG_LISTS, ConfigSnapshot, GameAdapter, PlayerState } from './game';
import { describeError, Logger } from './logger';
import { shortName, summarizeFamilies } from './names';

export interface ProbeOptions {
    /** Config assets whose name or path matches this are read as the moveset source. */
    sourcePattern?: RegExp;
    /** Ticks to wait for the asset registry before warning once. */
    registryWarnAfterTicks?: number;
}

/** Config classes whose moveset lists are logged. */
export const WEAPON_CONFIG_CLASS = /WeaponConfig/;
export const DEFAULT_SOURCE_PATTERN = /HeiMoShang/i;
export const DEFAULT_REGISTRY_WARN_AFTER_TICKS = 60;

export class Probe {
    private lastPlayerKey = '';
    /** Last error logged per probe step, so a repeating error is logged once. */
    private readonly lastErrors = new Map<string, string>();
    private registryDone = false;
    private registryWaitTicks = 0;
    private readonly sourcePattern: RegExp;
    private readonly registryWarnAfterTicks: number;

    constructor(
        private readonly game: GameAdapter,
        private readonly log: Logger,
        options: ProbeOptions = {},
    ) {
        this.sourcePattern = options.sourcePattern ?? DEFAULT_SOURCE_PATTERN;
        this.registryWarnAfterTicks = options.registryWarnAfterTicks ?? DEFAULT_REGISTRY_WARN_AFTER_TICKS;
    }

    /** True once the registry search has run (successfully or not). */
    isRegistryDone(): boolean {
        return this.registryDone;
    }

    /** Runs one probe step. Never throws: errors are logged once each. */
    tick(): void {
        this.guard('player probe', () => this.probePlayer());
        if (!this.registryDone) {
            this.guard('registry search', () => this.probeRegistry(), () => {
                // Don't retry a search that throws every second.
                this.registryDone = true;
            });
        }
    }

    private guard(what: string, action: () => void, onError?: () => void): void {
        try {
            action();
            this.lastErrors.delete(what);
        } catch (error) {
            const message = `${what} failed: ${describeError(error)}`;
            if (message !== this.lastErrors.get(what)) this.log.error(message);
            this.lastErrors.set(what, message);
            onError?.();
        }
    }

    private probePlayer(): void {
        const state = this.game.readPlayer();
        const key = playerKey(state);
        if (key === this.lastPlayerKey) return;
        const previous = this.lastPlayerKey;
        this.lastPlayerKey = key;

        if (state.status !== 'ok') {
            this.log.warn(`no player yet (status=${state.status}, map=${state.map || '?'})`);
            return;
        }

        this.log.info(
            `player state ${previous ? 'changed' : 'found'}: map=${state.map || '?'} ` +
                `granted weapon abilities=${state.grantedWeaponAbilities}`,
        );
        if (state.grantedFamilies) this.log.info(`granted weapon ability families: ${state.grantedFamilies}`);
        if (state.backpack) {
            const b = state.backpack;
            this.log.info(
                `backpack: currentWeaponId=${b.currentWeaponId || '<none>'} currentIndex=${b.currentIndex} ` +
                    `mainWeapons=[${b.mainWeapons.join(', ')}]`,
            );
        } else {
            this.log.warn('backpack: could not read PBZBackPackSubsystem');
        }

        if (state.slots.length === 0) {
            this.log.warn('no weapon slots on CharacterWeaponsComponent');
            return;
        }
        for (const slot of state.slots) {
            this.log.info(
                `slot ${slot.slot}: current=${slot.currentIndex} weapons=[${slot.weaponPaths.map((p) => (p ? shortName(p) : '<empty>')).join(', ')}]`,
            );
            if (slot.currentIndex < 0 || !slot.weaponPaths[slot.currentIndex]) {
                this.log.info(`slot ${slot.slot}: no weapon in hand`);
                continue;
            }
            const config = this.game.readHeldConfig(slot.slot);
            if (config) this.logConfig(`held[${slot.slot}]`, config);
            else this.log.warn(`slot ${slot.slot}: could not read the held weapon config`);
        }
    }

    private probeRegistry(): void {
        if (!this.game.isRegistryReady()) {
            this.registryWaitTicks++;
            if (this.registryWaitTicks === this.registryWarnAfterTicks) {
                this.log.warn(`asset registry still not ready after ${this.registryWaitTicks} ticks, still waiting`);
            }
            return;
        }
        this.registryDone = true;

        const assets = this.game.findWeaponConfigAssets();
        this.log.info(`registry: found ${assets.length} weapon config asset(s)`);
        this.log.list('info', 'registry configs', assets.map((a) => `${a.name} [${a.className}]`));

        const sources = assets.filter((a) => this.sourcePattern.test(a.path) || this.sourcePattern.test(a.name));
        if (sources.length === 0) {
            this.log.warn(`registry: no weapon config matches ${String(this.sourcePattern)}`);
            return;
        }
        for (const asset of sources) {
            this.log.info(`source candidate: ${asset.path}`);
            const config = this.game.loadConfig(asset);
            if (config) this.logConfig(`source[${asset.name}]`, config);
            else this.log.warn(`source candidate ${asset.name}: could not load`);
        }
    }

    private logConfig(label: string, config: ConfigSnapshot): void {
        this.log.info(`${label} config=${config.path} class=${config.className}`);
        // Items such as medicine sit in weapon slots too; their configs have no moveset to log.
        if (!WEAPON_CONFIG_CLASS.test(config.className)) return;
        for (const listName of CONFIG_LISTS) {
            const items = config.lists[listName];
            if (!items) continue;
            const names = items.map(shortName);
            this.log.list('info', `${label} ${listName}`, names);
            if (names.length > 0) this.log.info(`${label} ${listName} families: ${summarizeFamilies(names)}`);
        }
        this.log.info(`${label} Change Armed Ability: ${config.changeArmedAbility ? shortName(config.changeArmedAbility) : '<none>'}`);
        for (const error of config.errors) this.log.warn(`${label} ${error}`);
    }
}

/** Identity of a player state. A new key means something worth logging changed. */
export function playerKey(state: PlayerState): string {
    return JSON.stringify([
        state.status,
        state.map,
        state.backpack ? [state.backpack.currentWeaponId, state.backpack.currentIndex, state.backpack.mainWeapons] : null,
        state.slots.map((s) => [s.slot, s.currentIndex, s.weaponPaths]),
        state.grantedWeaponAbilities,
        state.grantedFamilies,
    ]);
}
