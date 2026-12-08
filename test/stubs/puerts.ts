// Test stand-in for the game's 'puerts' module.
/* eslint-disable @typescript-eslint/no-explicit-any */

export const puertsFake: { gameInstance: any } = { gameInstance: null };

export const argv = {
    getByName: (name: string) => (name === 'GameInstance' ? puertsFake.gameInstance : undefined),
};

export function $ref<T>(value: T): { value: T } {
    return { value };
}

export function $unref<T>(ref: { value: T }): T {
    return ref.value;
}
