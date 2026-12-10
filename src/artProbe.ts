// v1.2.0 Stage 1: read-only Weapon Art probe.
//
// Logs, once the asset registry is ready, how four weapon configs bind their inputs to abilities
// (Weapon Combos) and what tags their non-combo abilities need, so Stage 2 can swap only the Weapon
// Art. Nothing in the game is changed. mod.ts runs it before the swaps on the same tick, so the
// Wooden Sanguine is read with its own bindings (the log says "original" or "swapped" to be sure).
//
// Infernal Rouge's Art has two states (a buff, then a recast attack during the buff). Round 1 found
// the Art is one CombatArt-tagged ability on every weapon, and the buff (GA_Hun_Tang_Buff) sits on the
// heavy attack and needs a tempering tag. Probe 2 (round 2) logs one short summary line per weapon
// (full dump under debug), then scans every main weapon config a few per tick for buff, recast
// (Reborn) and passive abilities, to find where the recast comes from.

import { ArtAbility, ArtBindingData, ArtInput, ArtReader, ArtSnapshot, ArtTrigger, AssetRef, GameAdapter, SwapEditor } from './game';
import { describeError, Logger } from './logger';
import { shortName } from './names';

/** Configs compared: the target, the Prologue (moveset source), HeiMoShang and the default Sanguine. */
export const ART_CONFIGS = ['Weapon_Hun_WoodenSword', 'Weapon_Hun_HeiMoShang_Prologue', 'Weapon_Hun_HeiMoShang', 'Weapon_Hun_Tang'];

/** Combo string abilities (A, AAB, B_Dash, Air_A_Draw, ...). Every other ability gets its own log line. */
export const COMBO_ABILITY = /_(?:Air_)?[AB]+(?:_(?:Alt|Dash|DashDraw|Draw|Snap))?$/;

/** Configs the scan reads per tick, so the 86 configs don't stall one frame. */
export const SCAN_PER_TICK = 4;

const ART_TAG = /\.CombatArt\./;
const BUFF_NAME = /(?:^|_)Buff(?:_|$)/;
const BUFF_TAG = /\.Buff$/;
const RECAST_NAME = /Reborn|Recast/i;

type Game = Pick<GameAdapter, 'isRegistryReady' | 'findWeaponConfigAssets'> & Pick<SwapEditor, 'loadWeaponConfig' | 'hasOriginal'> & ArtReader;

/** The abilities that matter for the Weapon Art, by kind. Passives are in a "Passive" list. */
export interface ArtSummary {
    art: ArtAbility[];
    buff: ArtAbility[];
    recast: ArtAbility[];
    passives: ArtAbility[];
}

export function summarize(s: ArtSnapshot): ArtSummary {
    const usable = s.abilities.filter((a) => !a.error);
    const passives = usable.filter((a) => a.list.includes('Passive'));
    const active = usable.filter((a) => !a.list.includes('Passive'));
    const unique = (list: ArtAbility[]) => list.filter((a, i) => list.findIndex((b) => b.name === a.name) === i);
    return {
        art: unique(active.filter((a) => a.abilityTags.some((t) => ART_TAG.test(t)))),
        buff: unique(active.filter((a) => BUFF_NAME.test(a.name) || a.abilityTags.some((t) => BUFF_TAG.test(t)))),
        recast: unique(active.filter((a) => RECAST_NAME.test(a.name))),
        passives: unique(passives),
    };
}

/** Inputs with a trigger (normal or under a tag condition) that starts the ability, and that trigger's required tags. */
export function bindingsOf(ability: ArtAbility, inputs: readonly ArtInput[]): { inputs: string[]; required: string[] } {
    const found = new Set<string>();
    const required = new Set<string>();
    for (const input of inputs) {
        for (const item of input.items) {
            for (const d of [item.normal, ...item.conditions.map(([, c]) => c)]) {
                for (const t of [...d.actions, ...d.combos, ...d.interruptLower]) {
                    if (!ability.abilityTags.includes(t.triggerTag)) continue;
                    found.add(input.input);
                    t.required.forEach((tag) => required.add(tag));
                }
            }
        }
    }
    return { inputs: [...found], required: [...required] };
}

/** "GA_X on IA_Y req=[...]", or "GA_X unbound" when no input starts it. */
function describeActive(a: ArtAbility, inputs: readonly ArtInput[]): string {
    const b = bindingsOf(a, inputs);
    const on = b.inputs.length ? ` on ${b.inputs.join('|')}` : ' unbound';
    return `${a.name}${on}${formatTags('req', [...new Set([...b.required, ...a.required])])}${formatTags('grants', a.owned)}`;
}

/** One line per weapon: "art=[...] buff=[...] recast=[...] passives=[...]". */
export function summaryLine(s: ArtSnapshot, summary: ArtSummary = summarize(s)): string {
    const list = (items: ArtAbility[]) => `[${items.map((a) => describeActive(a, s.inputs)).join('; ')}]`;
    return (
        `art=${list(summary.art)} buff=${list(summary.buff)} recast=${list(summary.recast)} ` +
        `passives=[${summary.passives.map((a) => a.name).join(', ')}]`
    );
}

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
    private queue: AssetRef[] | null = null;
    private scanned = 0;
    private scanFound = 0;
    private scanFailed = 0;
    private readonly artTags = new Set<string>();

    constructor(
        private readonly game: Game,
        private readonly log: Logger,
        private readonly names: readonly string[] = ART_CONFIGS,
    ) {}

    /** True once the four configs and the scan are both finished. */
    isDone(): boolean {
        return this.done && this.queue?.length === 0;
    }

    /** Runs once the registry is ready, then scans a few configs per tick. Never throws; a failure is logged once and not retried. */
    tick(): void {
        if (this.isDone()) return;
        try {
            if (this.done) {
                this.scanTick();
                return;
            }
            if (!this.game.isRegistryReady()) return;
            this.done = true;
            this.run();
            const skip = new Set(this.names);
            this.queue = this.game.findWeaponConfigAssets().filter((a) => !skip.has(a.name));
            this.log.info(`art scan: ${this.queue.length} other weapon config(s), ${SCAN_PER_TICK} per tick`);
        } catch (error) {
            this.queue = [];
            const message = `art probe failed: ${describeError(error)}`;
            if (message !== this.lastError) this.log.error(message);
            this.lastError = message;
        }
    }

    private scanTick(): void {
        const queue = this.queue as AssetRef[];
        for (const asset of queue.splice(0, SCAN_PER_TICK)) {
            try {
                const snapshot = this.game.readArtAsset(asset);
                if (!snapshot) throw new Error('could not load');
                this.scanned++;
                const summary = summarize(snapshot);
                summary.art.forEach((a) => a.abilityTags.filter((t) => ART_TAG.test(t)).forEach((t) => this.artTags.add(t)));
                if (summary.buff.length || summary.recast.length || summary.passives.length) {
                    this.scanFound++;
                    this.log.info(`art scan ${asset.name}: ${summaryLine(snapshot, summary)}`);
                }
            } catch (error) {
                if (this.scanFailed++ === 0) this.log.warn(`art scan ${asset.name}: ${describeError(error)} (further failures only counted)`);
            }
        }
        if (queue.length) return;
        this.log.info(
            `art scan done: ${this.scanned} config(s) read, ${this.scanFound} with buff/recast/passives, ${this.scanFailed} failed; ` +
                `art tags=[${[...this.artTags].sort().join(', ')}]`,
        );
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
        this.log.info(`art summary ${shortName(s.path)} (${state}): ${summaryLine(s)}`);
        this.log.debug(`${label} (${state}) ${s.inputs.length} input(s), ${s.abilities.length} abilities, equip tags=[${s.equipTags.join(', ')}]`);
        for (const input of s.inputs) {
            if (input.error) {
                this.log.warn(`${label} input ${input.input} (${input.binding}): ${input.error}`);
                continue;
            }
            if (input.items.length === 0) this.log.debug(`${label} input ${input.input} (${input.binding}): no bindings`);
            input.items.forEach((item, index) => {
                const conditions = item.conditions.map(([tag, data]) => `; when ${tag}: ${formatBindingData(data, s.abilities)}`).join('');
                const description = item.description ? ` "${item.description}"` : '';
                this.log.debug(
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
            this.log.debug(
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
