// Wires the probes (weapons, damage, Weapon Art), the Mods Menu settings, the swaps (moveset and look) and the damage scale to a timer and provides stop() for hot reload.
// Kept separate from main.ts so it can be tested with a fake game and fake timers.

import { ArtProbe } from './artProbe';
import { DamageProbe } from './damage';
import { DamageScaler } from './damageScale';
import { ArtReader, DamageEditor, DamageReader, GameAdapter, SwapEditor } from './game';
import { Logger, LogSink } from './logger';
import { Globals, ModsMenuSettings } from './modsMenu';
import { Probe } from './probe';
import { activeParts, activeScale, ModSettings } from './settings';
import { DEFAULT_LOOK, DEFAULT_SWAP, Swapper, SwapRule } from './swap';

export const MOD_ID = 'prologue-sanguine-replaces-wooden';
export const MOD_VERSION = '1.1.0';
/** Test build of the work in progress, shown in the "started" line. Empty in a release. */
export const BUILD_TAG = 'art-probe.2';
export const TICK_MS = 1000;

export interface ModDeps {
    game: GameAdapter & SwapEditor & DamageReader & DamageEditor & ArtReader;
    swap?: SwapRule;
    look?: SwapRule;
    sink: LogSink;
    setInterval: (callback: () => void, ms: number) => unknown;
    clearInterval: (handle: unknown) => void;
    debug?: boolean;
    /** Where to look for globalThis.PBZModsMenu. Defaults to globalThis. */
    globals?: Globals;
}

export interface RunningMod {
    /** The loader awaits this before a hot reload or when the mod is disabled. */
    stop(): Promise<void>;
}

export function startMod(deps: ModDeps): RunningMod {
    const log = new Logger(MOD_ID, deps.sink, { debug: deps.debug });
    const probe = new Probe(deps.game, log);
    // Before the swaps, so the first damage read sees the Wooden Sanguine's own numbers.
    const damage = new DamageProbe(deps.game, log);
    // Also before the swaps (v1.2.0 Stage 1), for the Wooden Sanguine's own input bindings.
    const art = new ArtProbe(deps.game, log);
    const rule = deps.swap ?? DEFAULT_SWAP;
    const lookRule = deps.look ?? DEFAULT_LOOK;
    const swapper = new Swapper(deps.game, log, rule, 'moveset');
    const looks = new Swapper(deps.game, log, lookRule, 'look');
    // Test (v1.2.0 stage 1 round 2): the Prologue's passives on the Wooden Sanguine, off by default.
    const passives = new Swapper(deps.game, log, rule, 'passive');
    const scaler = new DamageScaler(deps.game, log, rule.target);
    // Settings from Mods Menu turn each swap on or off. Off restores the original; slots are never
    // touched, so a change reaches a weapon the player already has after a save reload.
    const applySettings = (settings: ModSettings): void => {
        const parts = activeParts(settings);
        for (const [part, swap] of [['moveset', swapper], ['look', looks], ['passive', passives]] as const) {
            if (parts[part]) swap.enable();
            else swap.disable();
        }
        scaler.setScale(activeScale(settings));
    };
    const menu = new ModsMenuSettings(deps.globals ?? (() => globalThis), log, MOD_VERSION, applySettings);
    let timer: unknown = undefined;
    let ticks = 0;

    log.info(
        `started (v${MOD_VERSION}${BUILD_TAG ? `+${BUILD_TAG}` : ''}, tick=${TICK_MS}ms): swap target=${rule.target} source=${rule.source}, ` +
            `look target=${lookRule.target} source=${lookRule.source}`,
    );
    // Mods Menu starts before PBZModLoader, so the saved settings usually apply before the first swap.
    menu.tick();
    log.flush();

    timer = deps.setInterval(() => {
        ticks++;
        menu.tick();
        probe.tick();
        damage.tick();
        art.tick();
        swapper.tick();
        looks.tick();
        passives.tick();
        scaler.tick();
        log.debug(`tick ${ticks}`);
        log.flush();
    }, TICK_MS);

    return {
        async stop(): Promise<void> {
            if (timer === undefined) return;
            deps.clearInterval(timer);
            timer = undefined;
            menu.stop();
            await swapper.stop();
            await looks.stop();
            await passives.stop();
            scaler.stop();
            log.info(`stopped after ${ticks} tick(s)`);
            log.flush(Number.POSITIVE_INFINITY);
        },
    };
}
