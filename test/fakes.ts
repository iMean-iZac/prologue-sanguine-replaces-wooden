// Small stand-ins for Unreal objects and containers, used by the 'ue' and 'puerts' stubs.
/* eslint-disable @typescript-eslint/no-explicit-any */

/**
 * Models PuerTS's handling of struct elements (plain objects without GetName): Get() returns a view
 * into the container, Add() copies, and Empty() frees the memory behind old views. Off by default;
 * tests that check struct safety turn it on.
 */
export const fakeMemory = { structsByPointer: false };

function isStruct(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !('GetName' in value);
}

/** Copies a struct the way UE does when it is added to a container. */
export function copyStruct<T>(value: T): T {
    return isStruct(value) ? ({ ...value } as T) : value;
}

function free(value: unknown): void {
    if (fakeMemory.structsByPointer && isStruct(value)) for (const key of Object.keys(value)) value[key] = null;
}

export class FakeTArray<T> {
    constructor(public items: T[] = []) {}
    Num(): number {
        return this.items.length;
    }
    Get(i: number): T {
        return this.items[i];
    }
    Add(...values: T[]): void {
        this.items.push(...values.map((v) => (fakeMemory.structsByPointer ? copyStruct(v) : v)));
    }
    Empty(): void {
        this.items.forEach(free);
        this.items = [];
    }
}

/** A sparse map like UE's TMap: some indices can be invalid (removed entries). */
export class FakeTMap<K, V> {
    constructor(public entries: ([K, V] | null)[] = []) {}
    GetMaxIndex(): number {
        return this.entries.length;
    }
    Num(): number {
        return this.entries.filter((e) => e != null).length;
    }
    IsValidIndex(i: number): boolean {
        return this.entries[i] != null;
    }
    GetKey(i: number): K {
        return (this.entries[i] as [K, V])[0];
    }
    Get(key: K): V | undefined {
        const entry = this.entries.find((e) => e && e[0] === key);
        return entry ? entry[1] : undefined;
    }
    Add(key: K, value: V): void {
        this.entries.push([key, fakeMemory.structsByPointer ? copyStruct(value) : value]);
    }
    Empty(): void {
        for (const entry of this.entries) if (entry) free(entry[1]);
        this.entries = [];
    }
}

export interface FakeObject {
    GetName(): string;
    GetOuter(): FakeObject | null;
    GetClass(): FakeObject;
    [key: string]: any;
}

/** An object named `name` inside package `pkg` (pass null for no outer). */
export function fakeObject(name: string, pkg: string | null = null, cls = 'Object', props: Record<string, any> = {}): FakeObject {
    const outer = pkg === null ? null : fakeObject(pkg, null, 'Package');
    const classObject: FakeObject = {
        GetName: () => cls,
        GetOuter: () => null,
        GetClass: () => classObject,
    };
    return {
        GetName: () => name,
        GetOuter: () => outer,
        GetClass: () => classObject,
        ...props,
    };
}

/** A class object as found in ability lists, e.g. "GA_Hun_HeiMoShang_A_C". */
export function fakeClass(name: string): FakeObject {
    return fakeObject(name, null, 'BlueprintGeneratedClass');
}

/** A PBZ_MainWeaponConfig-like data asset. */
export function fakeConfig(
    pkg: string,
    name: string,
    lists: Partial<Record<string, string[]>> = {},
    changeArmed: string | null = null,
): FakeObject {
    const props: Record<string, any> = {};
    for (const [list, names] of Object.entries(lists)) props[list] = new FakeTArray((names ?? []).map(fakeClass));
    props['Change Armed Ability'] = changeArmed ? fakeClass(changeArmed) : null;
    return fakeObject(name, pkg, 'PBZ_MainWeaponConfig_C', props);
}

export function fakeTag(name: string): { TagName: string } {
    return { TagName: name };
}

export function fakeAssetData(packageName: string, assetName: string, className: string): any {
    return {
        PackageName: packageName,
        PackagePath: packageName.slice(0, packageName.lastIndexOf('/')),
        AssetName: assetName,
        AssetClass: className,
        AssetClassPath: { PackageName: '/Script/X', AssetName: className },
    };
}
