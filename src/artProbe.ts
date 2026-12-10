// v1.2.0 Stage 1: read-only Weapon Art probe.
//
// Logs, once the asset registry is ready, how four weapon configs bind their inputs to abilities
// (Weapon Combos) and what tags their non-combo abilities need, so Stage 2 can swap only the Weapon
// Art. Nothing in the game is changed. mod.ts runs it before the swaps on the same tick, so the
// Wooden Sanguine is read with its own bindings (the log says "original" or "swapped" to be sure).
//
// Infernal Rouge's Art has two states (a buff, then a recast attack during the buff). In the
// bindings that should show up as one input with normal triggers plus triggers under a tag
// condition, and the recast ability may require the buff's tag.

import { ArtAbility, ArtBindingData, ArtInput, ArtReader, ArtSnapshot, ArtTrigger, GameAdapter, SwapEditor } from './game';
import { describeError, Logger } from './logger';
import { shortName } from './names';

/** Configs compared: the target, the Prologue (moveset source), HeiMoShang and the default Sanguine. */
export const ART_CONFIGS = ['Weapon_Hun_WoodenSword', 'Weapon_Hun_HeiMoShang_Prologue', 'Weapon_Hun_HeiMoShang', 'Weapon_Hun_Tang'];

/** Combo string abilities (A, AAB, B_Dash, Air_A_Draw, ...). Every other ability gets its own log line. */
export const COMBO_ABILITY = /_(?:Air_)?[AB]+(?:_(?:Alt|Dash|DashDraw|Draw|Snap))?$/;

type Game = Pick<GameAdapter, 'isRegistryReady'> & Pick<SwapEditor, 'loadWeaponConfig' | 'hasOriginal'> & ArtReader;

/** "GA_Hun_Tang_C" -> "*_C": the move without its weapon family, so weapons can be compared. */
export function moveOf(ability: string): string {
    return ability.replace(/^GA_Hun_[A-Za-z0-9]+_/, '*_');
}

/** Abilities of the config whose ability tags include the trigger's tag ([] when none does). */
export function resolveTrigger(trigger: ArtTrigger, abilities: readonly ArtAbility[]): string[] {
    const names = abilities.filter((a) => a.abilityTags.includes(trigger.triggerTag)).map((a) => a.name);
    return [...new Set(names)];
}

function formatTags(label: string, tags: readonly string[]): string {
    return tags.length ? ` ${label}=[${tags.join(', ')}]` : '';
}

/** "Tag.X->GA_A (debug GA_B) req=[...] ign=[...]" */
export function formatTrigger(trigger: ArtTrigger, abilities: readonly ArtAbility[]): string {
    const resolved = resolveTrigger(trigger, abilities);
    const target = resolved.length ? resolved.join('|') : '?';
    const debug = trigger.debugAbility ? ` (debug ${shortName(trigger.debugAbility)})` : '';
    return `${trigger.triggerTag}->${target}${debug}${formatTags('req', trigger.required)}${formatTags('ign', trigger.ignored)}`;
}

export function formatBindingData(data: ArtBindingData, abilities: readonly ArtAbility[]): string {
    const parts: string[] = [];
    for (const [label, triggers] of [
        ['actions', data.actions],
        ['combos', data.combos],
        ['interrupt', data.interruptLower],
    ] as const) {
        if (triggers.length) parts.push(`${label}=[${triggers.map((t) => formatTrigger(t, abilities)).join('; ')}]`);
    }
    return parts.length ? parts.join(' ') : 'none';
}

/** Moves an input starts, family removed, e.g. "*_C1 | Tag.Buff: *_Reborn". Used to compare weapons. */
export function inputSignature(input: ArtInput, abilities: readonly ArtAbility[]): string {
    const moves = (data: ArtBindingData) =>
        [...data.actions, ...data.combos, ...data.interruptLower]
            .map((t) => {
                const resolved = resolveTrigger(t, abilities);
                return resolved.length ? resolved.map(moveOf).join('|') : t.triggerTag;
            })
            .join(',');
    return input.items
        .map((item) => [moves(item.normal), ...item.conditions.map(([tag, data]) => `${tag}: ${moves(data)}`)].join(' | '))
        .join(' / ');
}

export class ArtProbe {
    private done = false;
    private lastError = '';

    constructor(
        private readonly game: Game,
        private readonly log: Logger,
        private readonly names: readonly string[] = ART_CONFIGS,
    ) {}

    isDone(): boolean {
        return this.done;
    }

    /** Runs once the registry is ready. Never throws; a failed run is logged and not retried. */
    tick(): void {
        if (this.done) return;
        try {
            if (!this.game.isRegistryReady()) return;
            this.done = true;
            this.run();
        } catch (error) {
            const message = `art probe failed: ${describeError(error)}`;
            if (message !== this.lastError) this.log.error(message);
            this.lastError = message;
        }
    }

    private run(): void {
        const snapshots: ArtSnapshot[] = [];
        for (const name of this.names) {
            const path = this.game.loadWeaponConfig(name);
            if (!path) {
                this.log.warn(`art[${name}]: weapon config not found`);
                continue;
            }
            try {
                const snapshot = this.game.readArt(path);
                const state = this.game.hasOriginal(path, 'moveset') ? 'swapped' : 'original';
                this.logSnapshot(snapshot, state);
                snapshots.push(snapshot);
            } catch (error) {
                this.log.warn(`art[${name}]: could not read (${describeError(error)})`);
            }
        }
        const differing = this.logDiff(snapshots);
        this.log.info(
            `art probe done: ${snapshots.length} of ${this.names.length} config(s) read, ` +
                `${differing.length} input(s) differ${differing.length ? `: ${differing.join(', ')}` : ''}`,
        );
    }

    private logSnapshot(s: ArtSnapshot, state: string): void {
        const label = `art[${shortName(s.path)}]`;
        this.log.info(`${label} (${state}) ${s.inputs.length} input(s), ${s.abilities.length} abilities, equip tags=[${s.equipTags.join(', ')}]`);
        for (const input of s.inputs) {
            if (input.error) {
                this.log.warn(`${label} input ${input.input} (${input.binding}): ${input.error}`);
                continue;
            }
            if (input.items.length === 0) this.log.info(`${label} input ${input.input} (${input.binding}): no bindings`);
            input.items.forEach((item, index) => {
                const conditions = item.conditions.map(([tag, data]) => `; when ${tag}: ${formatBindingData(data, s.abilities)}`).join('');
                const description = item.description ? ` "${item.description}"` : '';
                this.log.info(
                    `${label} input ${input.input} #${index} (${input.binding}, p=${item.priority})${description}: ` +
                        `${formatBindingData(item.normal, s.abilities)}${conditions}`,
                );
            });
        }
        const special = s.abilities.filter((a) => !COMBO_ABILITY.test(a.name));
        for (const a of special) {
            if (a.error) {
                this.log.warn(`${label} ability ${a.name} [${a.list}]: ${a.error}`);
                continue;
            }
            this.log.info(
                `${label} ability ${a.name} [${a.list}]: tags=[${a.abilityTags.join(', ')}]` +
                    `${formatTags('requires', a.required)}${formatTags('blocked', a.blocked)}${formatTags('grants', a.owned)}` +
                    ` cost=${a.cost ? shortName(a.cost) : 'none'} cooldown=${a.cooldown ? shortName(a.cooldown) : 'none'}`,
            );
        }
        for (const error of s.errors) this.log.warn(`${label} ${error}`);
    }

    /** Logs each input whose moves differ between the configs; returns their names. */
    private logDiff(snapshots: readonly ArtSnapshot[]): string[] {
        if (snapshots.length < 2) return [];
        const inputs = [...new Set(snapshots.flatMap((s) => s.inputs.map((i) => i.input)))].sort();
        const differing: string[] = [];
        for (const name of inputs) {
            const signatures = snapshots.map((s) => {
                const input = s.inputs.find((i) => i.input === name);
                return input ? inputSignature(input, s.abilities) || 'none' : 'missing';
            });
            if (new Set(signatures).size === 1) continue;
            differing.push(name);
            const parts = snapshots.map((s, i) => `${shortName(s.path)}=${signatures[i]}`);
            this.log.info(`art diff ${name}: ${parts.join('; ')}`);
        }
        return differing;
    }
}
