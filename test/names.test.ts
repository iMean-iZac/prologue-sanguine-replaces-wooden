import { describe, expect, it } from 'vitest';
import { abilityFamily, shortName, summarizeFamilies } from '../src/names';

describe('shortName', () => {
    it('strips the package path and the _C class suffix', () => {
        expect(shortName('/PBZCombatAsset/A/GA_Hun_HeiMoShang_A.GA_Hun_HeiMoShang_A_C')).toBe('GA_Hun_HeiMoShang_A');
    });
    it('handles bare names and object paths without _C', () => {
        expect(shortName('GA_Hun_Young_A_C')).toBe('GA_Hun_Young_A');
        expect(shortName('/Game/DA_Weapon.DA_Weapon')).toBe('DA_Weapon');
        expect(shortName('Plain')).toBe('Plain');
    });
});

describe('abilityFamily', () => {
    it.each([
        ['GA_Hun_HeiMoShang_AAB_C', 'HeiMoShang'],
        ['GA_Hun_WoodenSword_A', 'WoodenSword'],
        ['GA_Hun_Young_A', 'Young'],
        ['/Path/GA_Hun_Tang_B.GA_Hun_Tang_B_C', 'Tang'],
        ['GA_HeiMoShang_RebornPassive', 'other'],
        ['ABP_Layer', 'other'],
    ])('%s -> %s', (name, family) => {
        expect(abilityFamily(name)).toBe(family);
    });
});

describe('summarizeFamilies', () => {
    it('says none for an empty list', () => {
        expect(summarizeFamilies([])).toBe('none');
    });
    it('counts families, largest first, ties alphabetical', () => {
        expect(summarizeFamilies(['GA_Hun_HeiMoShang_A', 'GA_Hun_HeiMoShang_B', 'Foo', 'GA_Hun_Tang_A'])).toBe(
            'HeiMoShang=2, Tang=1, other=1',
        );
    });
});
