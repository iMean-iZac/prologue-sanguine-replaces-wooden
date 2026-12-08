// Helpers that turn Unreal object paths and ability class names into short, readable text.

/**
 * Short name of an asset or class path.
 * "/PBZCombatAsset/.../GA_Hun_HeiMoShang_A.GA_Hun_HeiMoShang_A_C" -> "GA_Hun_HeiMoShang_A"
 */
export function shortName(path: string): string {
    const afterSlash = path.slice(path.lastIndexOf('/') + 1);
    const dot = afterSlash.lastIndexOf('.');
    const name = dot >= 0 ? afterSlash.slice(dot + 1) : afterSlash;
    return name.endsWith('_C') ? name.slice(0, -2) : name;
}

/**
 * Moveset family of an ability, read from its name.
 * "GA_Hun_HeiMoShang_AAB" -> "HeiMoShang", "GA_Hun_WoodenSword_A" -> "WoodenSword",
 * "GA_Hun_Young_A" -> "Young". Anything else -> "other".
 */
export function abilityFamily(name: string): string {
    const match = /^GA_Hun_([A-Za-z0-9]+)_/.exec(shortName(name));
    return match ? match[1] : 'other';
}

/** Counts abilities per family, largest first: "HeiMoShang=33, other=2". */
export function summarizeFamilies(names: readonly string[]): string {
    if (names.length === 0) return 'none';
    const counts = new Map<string, number>();
    for (const name of names) {
        const family = abilityFamily(name);
        counts.set(family, (counts.get(family) ?? 0) + 1);
    }
    return [...counts.entries()]
        .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
        .map(([family, count]) => `${family}=${count}`)
        .join(', ');
}
