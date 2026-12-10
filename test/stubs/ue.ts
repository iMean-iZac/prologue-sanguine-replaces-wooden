// Test stand-in for the game's 'ue' module. Tests set fields on `fake` to shape the "game".
/* eslint-disable @typescript-eslint/no-explicit-any */
import { copyStruct, FakeTArray, FakeTMap } from '../fakes';

export const fake: {
    levelName: string;
    pawn: any;
    pawnValid: boolean;
    backpack: any;
    backpackThrows: boolean;
    registry: any;
    registryAssets: Record<string, any[]>;
    loadedAssets: Map<string, any>;
    /** 'ok' duplicates, 'null' returns null, 'throw' throws, 'wrong' returns a copy that differs. */
    duplicate: 'ok' | 'null' | 'throw' | 'wrong';
    duplicates: { source: any; outer: any }[];
    /** [power, shachi] returned by GetWeaponPower, or 'throw'. */
    weaponPower: [number, number] | 'throw';
    weaponPowerCalls: { config: any; avatar: any }[];
} = {} as any;

export function resetFake(): void {
    fake.levelName = 'TestMap';
    fake.pawn = null;
    fake.pawnValid = true;
    fake.backpack = null;
    fake.backpackThrows = false;
    fake.registry = null;
    fake.registryAssets = {};
    fake.loadedAssets = new Map();
    fake.duplicate = 'ok';
    fake.duplicates = [];
    fake.weaponPower = [0, 0];
    fake.weaponPowerCalls = [];
}
resetFake();

/** Deep enough copy of a fake config: new containers holding copies of their structs. */
function duplicateFake(source: any): any {
    const copy: any = {};
    for (const [key, value] of Object.entries(source)) {
        if (value instanceof FakeTArray) copy[key] = new FakeTArray(value.items.map(copyStruct));
        else if (value instanceof FakeTMap) copy[key] = new FakeTMap(value.entries.map((e) => e && [e[0], copyStruct(e[1])]));
        else copy[key] = value;
    }
    return copy;
}

export const SGameAIFunctionLibrary = {
    DuplicateObject: (source: any, outer: any) => {
        fake.duplicates.push({ source, outer });
        if (fake.duplicate === 'throw') throw new Error('duplicate boom');
        if (fake.duplicate === 'null') return null;
        const copy = duplicateFake(source);
        if (fake.duplicate === 'wrong') copy['Display Data'] = new FakeTArray([]);
        if (fake.duplicate === 'wrong') copy['Equip Abilities'] = new FakeTArray([]);
        return copy;
    },
    /** Fake classes carry their default object in a `cdo` field; 'throw' throws. */
    GetClassDefaultObject: (cls: any) => {
        if (cls?.cdo === 'throw') throw new Error('cdo boom');
        return cls?.cdo ?? null;
    },
};

export const PBZ_WeaponConfigBase = {
    GetWeaponPower: (config: any, avatar: any, power: { value: number }, shachi: { value: number }) => {
        fake.weaponPowerCalls.push({ config, avatar });
        if (fake.weaponPower === 'throw') throw new Error('power boom');
        power.value = fake.weaponPower[0];
        shachi.value = fake.weaponPower[1];
    },
};

export const GameplayStatics = {
    GetCurrentLevelName: (_ctx: unknown, _strip: boolean) => fake.levelName,
    GetPlayerPawn: (_ctx: unknown, _index: number) => fake.pawn,
};

export const KismetSystemLibrary = {
    IsValid: (object: unknown) => !!object && fake.pawnValid,
};

export const CharacterWeaponsComponent = { StaticClass: () => 'CharacterWeaponsComponent' };
export const PBZBackPackSubsystem = { StaticClass: () => 'PBZBackPackSubsystem' };
export const AssetData = { StaticClass: () => 'AssetData' };

export const SubsystemBlueprintLibrary = {
    GetWorldSubsystem: (_ctx: unknown, cls: unknown) => {
        if (fake.backpackThrows) throw new Error('subsystem boom');
        return cls === 'PBZBackPackSubsystem' ? fake.backpack : null;
    },
};

export const AssetRegistryHelpers = {
    GetAssetRegistry: () => fake.registry,
    GetAsset: (data: any) => fake.loadedAssets.get(`${data.PackageName}.${data.AssetName}`) ?? null,
};

/** Default fake registry: serves fake.registryAssets by root path. */
export function makeRegistry(loading = false): any {
    return {
        IsLoadingAssets: () => loading,
        GetAssetsByPath: (root: string, out: { value: unknown }, _recursive: boolean, _diskOnly: boolean) => {
            if (!(root in fake.registryAssets)) return false;
            out.value = new FakeTArray(fake.registryAssets[root]);
            return true;
        },
    };
}

export function NewArray(): FakeTArray<unknown> {
    return new FakeTArray();
}
