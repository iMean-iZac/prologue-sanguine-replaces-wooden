// Optional: add declarations for extra APIs you have verified in your game build.
// The shared UE/PuerTS/global declarations come from vendor/game-api (the SDK game types, downloaded by scripts/fetch-game-api.cjs).
// Use `declare module 'ue' { ... }` to extend them without copying the SDK.

declare module 'ue' {
    import * as UE from 'ue';
    /**
     * Struct-typed native array, e.g. `NewArray(UE.AssetData)`.
     * Used by PBZModLoader's own scripts/asset-inventory-probe.js on the 2026-11-04 build.
     */
    export function NewArray<T>(type: UE.$StructType<T>): UE.TArray<T>;
}
