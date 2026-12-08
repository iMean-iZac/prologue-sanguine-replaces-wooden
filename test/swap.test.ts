import { beforeEach, describe, expect, it } from 'vitest';
import { FieldCopyResult, SwapEditor, SwapPart } from '../src/game';
import { Logger } from '../src/logger';
import { DEFAULT_LOOK, DEFAULT_SWAP, Swapper } from '../src/swap';

const SRC = '/W/HeiMoShang/Weapon_Hun_HeiMoShang_Prologue.Weapon_Hun_HeiMoShang_Prologue';
const TGT = '/W/WoodenSword/Weapon_Hun_WoodenSword.Weapon_Hun_WoodenSword';

const APPLIED =
    '[INFO] swap applied: Weapon_Hun_WoodenSword now uses Weapon_Hun_HeiMoShang_Prologue (2 field(s), equip abilities=44)';
const NEW_IN_SLOT = '[WARN] Weapon_Hun_WoodenSword is already in a slot: reload your save (without saving first) to get the new moveset';
const NEW_NOT_IN_SLOT =
    '[INFO] Weapon_Hun_WoodenSword is not in a slot: the game grants the new moveset when it is picked up or a save loads';
const RESTORED = '[INFO] restored original moveset on Weapon_Hun_WoodenSword (1 field(s))';

/** A fake editor where each config's moveset and look are just strings. */
class FakeEditor implements SwapEditor {
    registryReady = true;
    paths: Record<string, string | null> = { [DEFAULT_SWAP.source]: SRC, [DEFAULT_SWAP.target]: TGT };
    moveset: Record<string, string> = { [SRC]: 'heimo', [TGT]: 'wooden' };
    look: Record<string, string> = { [SRC]: 'sanguine-look', [TGT]: 'wooden-look' };
    originals: Record<string, string> = {};
    lookOriginals: Record<string, string> = {};
    copyFailed: string[] = [];
    copyTakesEffect = true;
    inSlot = false;
    throwOn: string | null = null;
    calls = { copy: 0, restore: 0, isInSlot: 0 };
    parts: SwapPart[] = [];

    private values(part: SwapPart): Record<string, string> {
        return part === 'look' ? this.look : this.moveset;
    }
    private saved(part: SwapPart): Record<string, string> {
        return part === 'look' ? this.lookOriginals : this.originals;
    }

    isRegistryReady(): boolean {
        return this.registryReady;
    }
    loadWeaponConfig(name: string): string | null {
        if (this.throwOn === 'load') throw new Error('load boom');
        return this.paths[name] ?? null;
    }
    fingerprint(path: string, part: SwapPart): string {
        return this.values(part)[path];
    }
    summary(path: string, part: SwapPart): string {
        if (part === 'look') return `display=${this.look[path]}`;
        return `equip abilities=${this.moveset[path] === 'heimo' ? 44 : 36}`;
    }
    saveOriginal(path: string, part: SwapPart): void {
        if (this.throwOn === 'save') throw new Error('no safe copy');
        const saved = this.saved(part);
        if (!(path in saved)) saved[path] = this.values(part)[path];
    }
    hasOriginal(path: string, part: SwapPart): boolean {
        return path in this.saved(part);
    }
    copyFields(from: string, to: string, part: SwapPart): FieldCopyResult {
        this.calls.copy++;
        this.parts.push(part);
        const values = this.values(part);
        if (this.copyTakesEffect) values[to] = values[from];
        if (part === 'look') return { copied: ['Display Data'], failed: this.copyFailed };
        return { copied: ['Equip Abilities', 'Weapon Combos'], failed: this.copyFailed };
    }
    restoreOriginal(path: string, part: SwapPart): FieldCopyResult {
        this.calls.restore++;
        if (this.throwOn === 'restore') throw new Error('restore boom');
        this.values(part)[path] = this.throwOn === 'garbage' ? 'garbage' : this.saved(part)[path];
        return { copied: part === 'look' ? ['Display Data'] : ['Equip Abilities'], failed: [] };
    }
    isInSlot(_path: string): boolean {
        this.calls.isInSlot++;
        if (this.throwOn === 'slot') throw new Error('slot boom');
        return this.inSlot;
    }
}

let editor: FakeEditor;
let out: string[];
let log: Logger;
let swapper: Swapper;

function run(ticks = 1): string[] {
    for (let i = 0; i < ticks; i++) swapper.tick();
    return drain();
}

function drain(): string[] {
    log.flush(Number.POSITIVE_INFINITY);
    const lines = out.map((l) => l.replace('[PBZMOD] t ', ''));
    out.length = 0;
    return lines;
}

function makeSwapper(): Swapper {
    return new Swapper(editor, log, DEFAULT_SWAP);
}

beforeEach(() => {
    editor = new FakeEditor();
    out = [];
    log = new Logger('t', { log: (l) => out.push(l), error: (l) => out.push(l) });
    swapper = makeSwapper();
});

describe('Swapper', () => {
    it('targets the Wooden Sanguine with the Prologue HeiMoShang moveset by default', () => {
        expect(DEFAULT_SWAP).toEqual({ target: 'Weapon_Hun_WoodenSword', source: 'Weapon_Hun_HeiMoShang_Prologue' });
    });

    it('waits quietly until the asset registry is ready', () => {
        editor.registryReady = false;
        expect(run(3)).toEqual([]);
        expect(swapper.getState()).toBe('waiting');
    });

    it('applies the swap and says the game grants it at pickup or save load when not in a slot', () => {
        expect(run()).toEqual([APPLIED, NEW_NOT_IN_SLOT]);
        expect(editor.originals[TGT]).toBe('wooden');
        expect(swapper.getState()).toBe('active');
    });

    it('asks for a save reload when the weapon is already in a slot', () => {
        editor.inSlot = true;
        expect(run()).toEqual([APPLIED, NEW_IN_SLOT]);
    });

    it('asks for a save reload when the slot check fails', () => {
        editor.throwOn = 'slot';
        expect(run()).toEqual([
            APPLIED,
            '[WARN] could not check whether Weapon_Hun_WoodenSword is in a slot (Error: slot boom); reload your save (without saving) to be sure',
        ]);
        expect(swapper.getState()).toBe('active');
    });

    it('does nothing more while the swap is still in place', () => {
        run(2);
        expect(run(5)).toEqual([]);
        expect(editor.calls.copy).toBe(1);
        expect(editor.calls.isInSlot).toBe(1);
    });

    it('re-applies the swap when the game reloads the original config', () => {
        run(2);
        editor.moveset[TGT] = 'wooden'; // config reloaded from disk, e.g. after a map change
        expect(run()[0]).toBe(
            '[INFO] swap re-applied (target config was reloaded): Weapon_Hun_WoodenSword now uses Weapon_Hun_HeiMoShang_Prologue (2 field(s), equip abilities=44)',
        );
        expect(editor.calls.copy).toBe(2);
    });

    it('warns about each field that could not be copied but still applies the rest', () => {
        editor.copyFailed = ['Weapon Attack Multipliers: property not found'];
        const lines = run();
        expect(lines[0]).toBe('[WARN] swap: could not copy Weapon Attack Multipliers: property not found');
        expect(lines[1]).toBe(APPLIED);
    });

    it('treats an already matching target as active without copying', () => {
        editor.moveset[TGT] = 'heimo';
        expect(run()).toEqual([]);
        expect(swapper.getState()).toBe('active');
        expect(editor.calls.copy).toBe(0);
    });

    it('disables itself with one error when a config is missing', () => {
        editor.paths[DEFAULT_SWAP.target] = null;
        expect(run(3)).toEqual(['[ERROR] swap disabled: weapon config not found (target Weapon_Hun_WoodenSword)']);
        expect(swapper.getState()).toBe('failed');

        editor = new FakeEditor();
        editor.paths = {};
        swapper = makeSwapper();
        expect(run()).toEqual([
            '[ERROR] swap disabled: weapon config not found (source Weapon_Hun_HeiMoShang_Prologue, target Weapon_Hun_WoodenSword)',
        ]);
    });

    it('restores and disables itself when writing to the config has no effect', () => {
        editor.copyTakesEffect = false;
        expect(run(3)).toEqual([
            '[ERROR] swap did not take effect: Weapon_Hun_WoodenSword still has its own Equip Abilities after the copy. Restoring the original and disabling the moveset swap.',
        ]);
        expect(editor.calls.restore).toBe(1);
        expect(editor.calls.isInSlot).toBe(0);
        expect(swapper.getState()).toBe('failed');
    });

    it('logs an unexpected error once and keeps trying', () => {
        editor.throwOn = 'load';
        expect(run(3)).toEqual(['[ERROR] swap failed: Error: load boom']);
        editor.throwOn = null;
        expect(run()[0]).toBe(APPLIED);
    });

    it('logs the same error again after a successful tick in between', () => {
        editor.throwOn = 'load';
        run();
        editor.throwOn = null;
        editor.moveset[TGT] = 'heimo';
        run();
        editor.throwOn = 'load';
        expect(run()).toEqual(['[ERROR] swap failed: Error: load boom']);
    });

    describe('disable and enable (settings)', () => {
        it('disable() restores the original, stops ticking, and enable() applies again on the next tick', () => {
            run();
            drain();
            swapper.disable();
            expect(drain()).toEqual([RESTORED, NEW_NOT_IN_SLOT.replace('new moveset', 'original moveset')]);
            expect(editor.moveset[TGT]).toBe('wooden');
            expect(swapper.getState()).toBe('disabled');
            expect(run(2)).toEqual([]);
            expect(editor.calls.copy).toBe(1);

            swapper.enable();
            expect(swapper.getState()).toBe('waiting');
            expect(run()).toEqual([
                '[INFO] swap re-applied (turned on in the settings): Weapon_Hun_WoodenSword now uses Weapon_Hun_HeiMoShang_Prologue (2 field(s), equip abilities=44)',
                NEW_NOT_IN_SLOT,
            ]);
            expect(editor.moveset[TGT]).toBe('heimo');
            // The original kept before the first change is still the one restored.
            expect(editor.originals[TGT]).toBe('wooden');
        });

        it('a later reload after re-enabling is reported as a reload again', () => {
            run();
            swapper.disable();
            swapper.enable();
            run();
            drain();
            editor.moveset[TGT] = 'wooden';
            expect(run()[0]).toContain('re-applied (target config was reloaded)');
        });

        it('disable() before the first apply changes nothing and keeps the swap off', () => {
            swapper.disable();
            expect(run(3)).toEqual([]);
            expect(editor.calls.copy).toBe(0);
            expect(editor.calls.restore).toBe(0);
            swapper.enable();
            expect(run()[0]).toBe(APPLIED);
        });

        it('disable() twice restores once, and enable() while on does nothing', () => {
            run();
            swapper.enable();
            expect(swapper.getState()).toBe('active');
            swapper.disable();
            swapper.disable();
            expect(editor.calls.restore).toBe(1);
        });

        it('stop() after disable() restores nothing more; enable() after stop() stays stopped', async () => {
            run();
            swapper.disable();
            await swapper.stop();
            expect(editor.calls.restore).toBe(1);
            drain();
            swapper.enable();
            expect(swapper.getState()).toBe('stopped');
            expect(run()).toEqual([]);
        });

        it('a failed swap stays failed', () => {
            editor.paths[DEFAULT_SWAP.source] = null;
            run();
            swapper.disable();
            swapper.enable();
            expect(swapper.getState()).toBe('failed');
        });
    });

    describe('stop', () => {
        it('restores the original moveset and asks for a save reload when the weapon is in a slot', async () => {
            run();
            editor.inSlot = true;
            drain();
            await swapper.stop();
            expect(drain()).toEqual([
                RESTORED,
                '[WARN] Weapon_Hun_WoodenSword is already in a slot: reload your save (without saving first) to get the original moveset',
            ]);
            expect(editor.moveset[TGT]).toBe('wooden');
            expect(swapper.getState()).toBe('stopped');
        });

        it('restores without a reload note being needed when the weapon is not in a slot', async () => {
            run();
            drain();
            await swapper.stop();
            expect(drain()).toEqual([
                RESTORED,
                '[INFO] Weapon_Hun_WoodenSword is not in a slot: the game grants the original moveset when it is picked up or a save loads',
            ]);
        });

        it('is safe to call twice and stops further ticks', async () => {
            run(2);
            await swapper.stop();
            await swapper.stop();
            drain();
            expect(editor.calls.restore).toBe(1);
            editor.moveset[TGT] = 'wooden';
            expect(run(2)).toEqual([]);
        });

        it('restores nothing when the swap was never applied', async () => {
            editor.registryReady = false;
            run();
            await swapper.stop();
            expect(drain()).toEqual([]);
            expect(editor.calls.restore).toBe(0);
        });

        it('restores nothing when no original was saved', async () => {
            run(2);
            editor.originals = {};
            await swapper.stop();
            expect(drain()).toEqual([]);
        });

        it('logs a restore error instead of throwing', async () => {
            run(2);
            editor.throwOn = 'restore';
            await expect(swapper.stop()).resolves.toBeUndefined();
            expect(drain()).toEqual(['[ERROR] restore failed: Error: restore boom']);
        });
    });
});

describe('Swapper for the look (Stage 3)', () => {
    const LOOK_APPLIED =
        '[INFO] appearance applied: Weapon_Hun_WoodenSword now looks like Weapon_Hun_HeiMoShang_Prologue (1 field(s), display=sanguine-look)';

    beforeEach(() => {
        swapper = new Swapper(editor, log, DEFAULT_LOOK, 'look');
    });

    it('uses the Prologue Sanguine look for the Wooden Sanguine by default', () => {
        expect(DEFAULT_LOOK).toEqual({ target: 'Weapon_Hun_WoodenSword', source: 'Weapon_Hun_HeiMoShang_Prologue' });
    });

    it('logs the original look once, then copies only the look, leaving the moveset alone', () => {
        expect(run()).toEqual([
            '[INFO] appearance: original look of Weapon_Hun_WoodenSword: display=wooden-look',
            LOOK_APPLIED,
            '[INFO] Weapon_Hun_WoodenSword is not in a slot: the game grants the new look when it is picked up or a save loads',
        ]);
        expect(editor.look[TGT]).toBe('sanguine-look');
        expect(editor.moveset[TGT]).toBe('wooden');
        expect(editor.parts).toEqual(['look']);
        expect(run(3)).toEqual([]);
    });

    it('asks for a save reload when the weapon is already in a slot', () => {
        editor.inSlot = true;
        expect(run()[2]).toBe(
            '[WARN] Weapon_Hun_WoodenSword is already in a slot: reload your save (without saving first) to get the new look',
        );
    });

    it('re-applies the look when the config is reloaded', () => {
        run();
        editor.look[TGT] = 'wooden-look';
        expect(run()[0]).toBe(
            '[INFO] appearance re-applied (target config was reloaded): Weapon_Hun_WoodenSword now looks like Weapon_Hun_HeiMoShang_Prologue (1 field(s), display=sanguine-look)',
        );
    });

    it('names the look in errors and warnings', () => {
        editor.copyFailed = ['Display Data: property not found'];
        expect(run()[1]).toBe('[WARN] appearance: could not copy Display Data: property not found');

        editor = new FakeEditor();
        editor.copyTakesEffect = false;
        swapper = new Swapper(editor, log, DEFAULT_LOOK, 'look');
        expect(run().slice(1)).toEqual([
            '[ERROR] appearance did not take effect: Weapon_Hun_WoodenSword still has its own Display Data after the copy. Restoring the original and disabling the look swap.',
        ]);

        editor = new FakeEditor();
        editor.paths = {};
        swapper = new Swapper(editor, log, DEFAULT_LOOK, 'look');
        expect(run()[0]).toBe(
            '[ERROR] appearance disabled: weapon config not found (source Weapon_Hun_HeiMoShang_Prologue, target Weapon_Hun_WoodenSword)',
        );

        editor = new FakeEditor();
        editor.throwOn = 'load';
        swapper = new Swapper(editor, log, DEFAULT_LOOK, 'look');
        expect(run()).toEqual(['[ERROR] appearance failed: Error: load boom']);
    });

    it('stop() restores the wooden look and asks for a reload when the weapon is in a slot', async () => {
        run();
        editor.inSlot = true;
        await swapper.stop();
        expect(drain()).toEqual([
            '[INFO] restored original look on Weapon_Hun_WoodenSword (1 field(s))',
            '[WARN] Weapon_Hun_WoodenSword is already in a slot: reload your save (without saving first) to get the original look',
        ]);
        expect(editor.look[TGT]).toBe('wooden-look');
        expect(editor.moveset[TGT]).toBe('wooden');
    });

    it('leaves the weapon unchanged and stops when no safe copy of the original can be kept', () => {
        editor.throwOn = 'save';
        expect(run(3).slice(1)).toEqual([
            '[ERROR] appearance not applied: Error: no safe copy. Weapon_Hun_WoodenSword is left unchanged.',
        ]);
        expect(editor.look[TGT]).toBe('wooden-look');
        expect(editor.calls.copy).toBe(0);
        expect(swapper.getState()).toBe('failed');
    });

    it('stop() reports a restore that does not match the original', async () => {
        run();
        editor.throwOn = 'garbage';
        await swapper.stop();
        expect(drain()).toContain(
            '[ERROR] restored look of Weapon_Hun_WoodenSword does not match its original. Quit the game without saving.',
        );
    });
});
