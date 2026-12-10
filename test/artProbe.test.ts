import { beforeEach, describe, expect, it } from 'vitest';
import {
    ART_CONFIGS,
    ArtProbe,
    COMBO_ABILITY,
    bindingsOf,
    formatTrigger,
    inputSignature,
    moveOf,
    resolveTrigger,
    SCAN_PER_TICK,
    summarize,
    summaryLine,
} from '../src/artProbe';
import { ArtAbility, ArtBindingData, ArtInput, ArtSnapshot, ArtTrigger, AssetRef } from '../src/game';
import { Logger } from '../src/logger';

const path = (name: string) => `/W/${name}.${name}`;

function trig(tag: string, extra: Partial<ArtTrigger> = {}): ArtTrigger {
    return { description: '', triggerTag: tag, debugAbility: null, required: [], ignored: [], ...extra };
}

function data(actions: ArtTrigger[] = [], combos: ArtTrigger[] = [], interruptLower: ArtTrigger[] = []): ArtBindingData {
    return { actions, combos, interruptLower };
}

function ability(name: string, tags: string[], extra: Partial<ArtAbility> = {}): ArtAbility {
    return { name, list: 'Equip Abilities', abilityTags: tags, required: [], blocked: [], owned: [], cost: null, cooldown: null, ...extra };
}

/** A weapon with a light attack on IA_Light and an Art on IA_Skill; family names its abilities. */
function weapon(name: string, family: string, twoState: boolean): ArtSnapshot {
    const light: ArtInput = {
        input: 'IA_Light',
        binding: 'IAB_Light',
        items: [{ priority: 1, description: '', normal: data([trig('Ability.A')]), conditions: [] }],
    };
    const art: ArtInput = {
        input: 'IA_Skill',
        binding: `IAB_${family}_Skill`,
        items: [
            {
                priority: 20,
                description: 'weapon art',
                normal: data([trig(`Ability.${family}.Art`, twoState ? { ignored: ['State.Buff'] } : {})]),
                conditions: twoState ? [['State.Buff', data([trig(`Ability.${family}.Recast`)])]] : [],
            },
        ],
    };
    const abilities = [
        ability(`GA_Hun_${family}_A`, ['Ability.A']),
        ability(`GA_Hun_${family}_${twoState ? 'C1' : 'C'}`, [`Ability.${family}.Art`], {
            owned: twoState ? ['State.Buff'] : [],
            cost: 'GE_Cost_C',
        }),
    ];
    if (twoState) abilities.push(ability(`GA_Hun_${family}_Reborn`, [`Ability.${family}.Recast`], { required: ['State.Buff'], cooldown: 'GE_CD_C' }));
    return { path: path(name), equipTags: ['Weapon.Sword'], inputs: [light, art], abilities, errors: [] };
}

class FakeGame {
    registryReady = true;
    swapped = new Set<string>();
    missing = new Set<string>();
    throwOn = new Set<string>();
    snapshots = new Map<string, ArtSnapshot>([
        [path('Weapon_Hun_WoodenSword'), weapon('Weapon_Hun_WoodenSword', 'WoodenSword', false)],
        [path('Weapon_Hun_HeiMoShang_Prologue'), weapon('Weapon_Hun_HeiMoShang_Prologue', 'HeiMoShang', true)],
        [path('Weapon_Hun_HeiMoShang'), weapon('Weapon_Hun_HeiMoShang', 'HeiMoShang', true)],
        [path('Weapon_Hun_Tang'), weapon('Weapon_Hun_Tang', 'Tang', false)],
    ]);
    reads: string[] = [];
    assets: AssetRef[] = [];
    scanSnapshots = new Map<string, ArtSnapshot | null>();
    findWeaponConfigAssets(): AssetRef[] {
        if (this.throwOn.has('find')) throw new Error('find boom');
        return this.assets;
    }
    readArtAsset(asset: AssetRef): ArtSnapshot | null {
        this.reads.push(asset.path);
        if (this.throwOn.has(asset.path)) throw new Error('scan boom');
        return this.scanSnapshots.get(asset.path) ?? null;
    }
    isRegistryReady(): boolean {
        if (this.throwOn.has('registry')) throw new Error('registry boom');
        return this.registryReady;
    }
    loadWeaponConfig(name: string): string | null {
        return this.missing.has(name) ? null : path(name);
    }
    hasOriginal(p: string): boolean {
        return this.swapped.has(p);
    }
    readArt(p: string): ArtSnapshot {
        this.reads.push(p);
        if (this.throwOn.has(p)) throw new Error('read boom');
        return this.snapshots.get(p)!;
    }
}

let game: FakeGame;
let out: string[];
let probe: ArtProbe;
let log: Logger;

function run(ticks = 1): string[] {
    for (let i = 0; i < ticks; i++) probe.tick();
    log.flush(Number.POSITIVE_INFINITY);
    return out;
}

beforeEach(() => {
    game = new FakeGame();
    out = [];
    log = new Logger('m', { log: (l) => out.push(l), error: (l) => out.push(l) }, { maxLineLength: 2000, debug: true });
    probe = new ArtProbe(game, log);
});

describe('helpers', () => {
    it('moveOf drops the weapon family', () => {
        expect(moveOf('GA_Hun_Tang_C')).toBe('*_C');
        expect(moveOf('GA_Hun_HeiMoShang_Reborn')).toBe('*_Reborn');
        expect(moveOf('GA_HeiMoShang_RebornPassive')).toBe('GA_HeiMoShang_RebornPassive');
    });

    it('COMBO_ABILITY matches combo strings only', () => {
        for (const name of ['GA_Hun_Tang_A', 'GA_Hun_Tang_AAAAB_Alt', 'GA_Hun_Tang_B_DashDraw', 'GA_Hun_Tang_Air_A_Draw', 'GA_Hun_Tang_A_Snap']) {
            expect(COMBO_ABILITY.test(name)).toBe(true);
        }
        for (const name of ['GA_Hun_Tang_C', 'GA_Hun_HeiMoShang_C1', 'GA_Hun_HeiMoShang_Reborn', 'GA_Hun_Tang_Buff', 'GA_Hun_Tang_SWT']) {
            expect(COMBO_ABILITY.test(name)).toBe(false);
        }
    });

    it('resolveTrigger finds abilities by ability tag, once each', () => {
        const abilities = [ability('GA_X', ['T']), ability('GA_X', ['T']), ability('GA_Y', ['U'])];
        expect(resolveTrigger(trig('T'), abilities)).toEqual(['GA_X']);
        expect(resolveTrigger(trig('Z'), abilities)).toEqual([]);
    });

    it('formatTrigger shows the ability, debug class and tag conditions', () => {
        const t = trig('T', { debugAbility: '/P/GA_D.GA_D_C', required: ['R'], ignored: ['I'] });
        expect(formatTrigger(t, [ability('GA_X', ['T'])])).toBe('T->GA_X (debug GA_D) req=[R] ign=[I]');
        expect(formatTrigger(trig('Z'), [])).toBe('Z->?');
    });

    it('inputSignature compares moves without the family and keeps unresolved tags', () => {
        const s = game.snapshots.get(path('Weapon_Hun_HeiMoShang'))!;
        expect(inputSignature(s.inputs[1], s.abilities)).toBe('*_C1 | State.Buff: *_Reborn');
        const odd: ArtInput = {
            input: 'IA',
            binding: 'B',
            items: [
                { priority: 0, description: '', normal: data([], [trig('Lost')], [trig('Ability.A')]), conditions: [] },
                { priority: 0, description: '', normal: data(), conditions: [] },
            ],
        };
        expect(inputSignature(odd, s.abilities)).toBe('Lost,*_A / ');
    });
});

describe('ArtProbe', () => {
    it('waits for the asset registry', () => {
        game.registryReady = false;
        expect(run(3)).toEqual([]);
        expect(probe.isDone()).toBe(false);
        game.registryReady = true;
        run();
        expect(probe.isDone()).toBe(true);
    });

    it('logs every config once, with inputs, conditions and the non-combo abilities', () => {
        const lines = run(3).join('\n');
        expect(game.reads).toHaveLength(ART_CONFIGS.length);
        expect(lines).toContain('art[Weapon_Hun_WoodenSword] (original) 2 input(s), 2 abilities, equip tags=[Weapon.Sword]');
        expect(lines).toContain(
            'art[Weapon_Hun_HeiMoShang] input IA_Skill #0 (IAB_HeiMoShang_Skill, p=20) "weapon art": ' +
                'actions=[Ability.HeiMoShang.Art->GA_Hun_HeiMoShang_C1 ign=[State.Buff]]; ' +
                'when State.Buff: actions=[Ability.HeiMoShang.Recast->GA_Hun_HeiMoShang_Reborn]',
        );
        expect(lines).toContain('art[Weapon_Hun_Tang] input IA_Light #0 (IAB_Light, p=1): actions=[Ability.A->GA_Hun_Tang_A]');
        expect(lines).toContain(
            'art[Weapon_Hun_HeiMoShang] ability GA_Hun_HeiMoShang_Reborn [Equip Abilities]: tags=[Ability.HeiMoShang.Recast] ' +
                'requires=[State.Buff] cost=none cooldown=GE_CD',
        );
        expect(lines).toContain('ability GA_Hun_HeiMoShang_C1 [Equip Abilities]: tags=[Ability.HeiMoShang.Art] grants=[State.Buff] cost=GE_Cost cooldown=none');
        expect(lines).not.toContain('ability GA_Hun_Tang_A ');
    });

    it('lists only the inputs whose moves differ between weapons', () => {
        const lines = run();
        const diff = lines.filter((l) => l.includes('art diff'));
        expect(diff).toEqual([
            '[PBZMOD] m [INFO] art diff IA_Skill: Weapon_Hun_WoodenSword=*_C; Weapon_Hun_HeiMoShang_Prologue=*_C1 | State.Buff: *_Reborn; ' +
                'Weapon_Hun_HeiMoShang=*_C1 | State.Buff: *_Reborn; Weapon_Hun_Tang=*_C',
        ]);
        expect(lines.at(-2)).toBe('[PBZMOD] m [INFO] art probe done: 4 of 4 config(s) read, 1 input(s) differ: IA_Skill');
    });

    it('marks a swapped config and reports an input missing on some weapons', () => {
        game.swapped.add(path('Weapon_Hun_WoodenSword'));
        game.snapshots.get(path('Weapon_Hun_Tang'))!.inputs.pop();
        const lines = run().join('\n');
        expect(lines).toContain('art[Weapon_Hun_WoodenSword] (swapped)');
        expect(lines).toContain('Weapon_Hun_Tang=missing');
    });

    it('logs binding errors, empty bindings, ability errors and snapshot errors as warnings', () => {
        const s = game.snapshots.get(path('Weapon_Hun_Tang'))!;
        s.inputs.push({ input: 'IA_Bad', binding: 'IAB_Bad', items: [], error: 'Error: boom' });
        s.inputs.push({ input: 'IA_None', binding: '<null>', items: [] });
        s.abilities.push(ability('GA_Hun_Tang_Buff', [], { error: 'Error: no class default object' }));
        s.errors.push('Owning Abilities: property not found');
        const lines = run().join('\n');
        expect(lines).toContain('[WARN] art[Weapon_Hun_Tang] input IA_Bad (IAB_Bad): Error: boom');
        expect(lines).toContain('[DEBUG] art[Weapon_Hun_Tang] input IA_None (<null>): no bindings');
        expect(lines).toContain('[WARN] art[Weapon_Hun_Tang] ability GA_Hun_Tang_Buff [Equip Abilities]: Error: no class default object');
        expect(lines).toContain('[WARN] art[Weapon_Hun_Tang] Owning Abilities: property not found');
        expect(lines).toContain('Weapon_Hun_Tang=*_C');
        expect(lines).toContain('IA_None: Weapon_Hun_WoodenSword=missing');
    });

    it('skips missing and unreadable configs and still finishes', () => {
        game.missing.add('Weapon_Hun_HeiMoShang');
        game.throwOn.add(path('Weapon_Hun_Tang'));
        const lines = run().join('\n');
        expect(lines).toContain('[WARN] art[Weapon_Hun_HeiMoShang]: weapon config not found');
        expect(lines).toContain('[WARN] art[Weapon_Hun_Tang]: could not read (Error: read boom)');
        expect(lines).toContain('art probe done: 2 of 4 config(s) read, 1 input(s) differ: IA_Skill');
    });

    it('does not compare when fewer than two configs were read', () => {
        probe = new ArtProbe(game, log, ['Weapon_Hun_Tang']);
        expect(run().at(-2)).toBe('[PBZMOD] m [INFO] art probe done: 1 of 1 config(s) read, 0 input(s) differ');
    });

    it('logs a failure once and never throws', () => {
        game.throwOn.add('registry');
        expect(() => run(3)).not.toThrow();
        expect(out.filter((l) => l.includes('art probe failed: Error: registry boom'))).toHaveLength(1);
    });

    it('keeps the full dump at debug: info only gets one summary line per weapon', () => {
        log = new Logger('m', { log: (l) => out.push(l), error: (l) => out.push(l) }, { maxLineLength: 2000 });
        probe = new ArtProbe(game, log);
        const lines = run();
        expect(lines.filter((l) => l.includes('art summary'))).toHaveLength(4);
        expect(lines.some((l) => l.includes(' input IA_') || l.includes(' ability GA_'))).toBe(false);
        expect(lines.join('\n')).toContain(
            'art summary Weapon_Hun_HeiMoShang (original): art=[] buff=[] recast=[GA_Hun_HeiMoShang_Reborn on IA_Skill req=[State.Buff]] passives=[]',
        );
    });

    it('scans the other configs a few per tick and logs only those with buff, recast or passives', () => {
        const others = ['Weapon_A', 'Weapon_B', 'Weapon_C', 'Weapon_D', 'Weapon_E', 'Weapon_Hun_Tang'];
        game.assets = others.map((name) => ({ path: path(name), name, className: 'PBZ_MainWeaponConfig_C' }));
        const tang = game.snapshots.get(path('Weapon_Hun_Tang'))!;
        const buffed: ArtSnapshot = {
            ...tang,
            path: path('Weapon_A'),
            abilities: [
                ...tang.abilities,
                ability('GA_Hun_Tang_Buff', ['Ability.Tang.Buff'], { required: ['CanBuff'] }),
                ability('GA_X_RebornPassive', [], { list: 'Equip Passive Abilities' }),
                ability('GA_X_Art2', ['Ability.Action.Hun.CombatArt.Atk02']),
            ],
        };
        game.scanSnapshots.set(path('Weapon_A'), buffed);
        game.scanSnapshots.set(path('Weapon_B'), { ...tang, path: path('Weapon_B') });
        game.scanSnapshots.set(path('Weapon_C'), { ...tang, path: path('Weapon_C') });
        game.throwOn.add(path('Weapon_D'));
        // Weapon_E has no snapshot: could not load.
        run();
        expect(out.join('\n')).toContain('art scan: 5 other weapon config(s), 4 per tick');
        expect(probe.isDone()).toBe(false);
        run();
        expect(out.join('\n')).toContain(
            'art scan Weapon_A: art=[GA_X_Art2 unbound] buff=[GA_Hun_Tang_Buff unbound req=[CanBuff]] recast=[] passives=[GA_X_RebornPassive]',
        );
        expect(out.filter((l) => l.includes('art scan Weapon_D') || l.includes('art scan Weapon_E'))).toEqual([
            '[PBZMOD] m [WARN] art scan Weapon_D: Error: scan boom (further failures only counted)',
        ]);
        expect(probe.isDone()).toBe(false);
        run();
        expect(probe.isDone()).toBe(true);
        expect(out.at(-1)).toBe(
            '[PBZMOD] m [INFO] art scan done: 3 config(s) read, 1 with buff/recast/passives, 2 failed; art tags=[Ability.Action.Hun.CombatArt.Atk02]',
        );
        const before = game.reads.length;
        run(2);
        expect(game.reads.length).toBe(before);
        expect(SCAN_PER_TICK).toBe(4);
    });

    it('stops when the config list cannot be found', () => {
        game.throwOn.add('find');
        run(3);
        expect(probe.isDone()).toBe(true);
        expect(out.filter((l) => l.includes('art probe failed: Error: find boom'))).toHaveLength(1);
    });
});

describe('summary helpers', () => {
    it('sorts abilities into art, buff, recast and passives, once each, skipping errors', () => {
        const s: ArtSnapshot = {
            path: path('W'),
            equipTags: [],
            inputs: [],
            errors: [],
            abilities: [
                ability('GA_Art', ['Ability.Action.Hun.CombatArt.Atk01']),
                ability('GA_Art', ['Ability.Action.Hun.CombatArt.Atk01'], { list: 'Owning Abilities' }),
                ability('GA_Thing', ['Ability.Special.Buff']),
                ability('GA_Hun_X_Reborn', []),
                ability('GA_P', [], { list: 'Owning Passive Abilities' }),
                ability('GA_Bad_Buff', [], { error: 'x' }),
            ],
        };
        const sum = summarize(s);
        expect(sum.art.map((a) => a.name)).toEqual(['GA_Art']);
        expect(sum.buff.map((a) => a.name)).toEqual(['GA_Thing']);
        expect(sum.recast.map((a) => a.name)).toEqual(['GA_Hun_X_Reborn']);
        expect(sum.passives.map((a) => a.name)).toEqual(['GA_P']);
        expect(summaryLine(s)).toBe('art=[GA_Art unbound] buff=[GA_Thing unbound] recast=[GA_Hun_X_Reborn unbound] passives=[GA_P]');
    });

    it('bindingsOf finds inputs through conditions, combos and interrupts with their required tags', () => {
        const a = ability('GA_B', ['T']);
        const inputs: ArtInput[] = [
            { input: 'IA_1', binding: 'B', items: [{ priority: 0, description: '', normal: data([], [trig('T', { required: ['R1'] })]), conditions: [] }] },
            { input: 'IA_2', binding: 'B', items: [{ priority: 0, description: '', normal: data(), conditions: [['C', data([], [], [trig('T', { required: ['R2', 'R1'] })])]] }] },
            { input: 'IA_3', binding: 'B', items: [{ priority: 0, description: '', normal: data([trig('U')]), conditions: [] }] },
        ];
        expect(bindingsOf(a, inputs)).toEqual({ inputs: ['IA_1', 'IA_2'], required: ['R1', 'R2'] });
    });
});
