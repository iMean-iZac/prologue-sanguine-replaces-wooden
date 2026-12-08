// Mod entry point. The loader runs this file top to bottom on start and on hot reload,
// and awaits the exported stop() before reloading or removing the mod.

import { startMod } from './mod';
import { UeGameAdapter } from './ueGame';

const mod = startMod({
    game: new UeGameAdapter(),
    sink: console,
    setInterval: (callback, ms) => setInterval(callback, ms),
    clearInterval: (handle) => clearInterval(handle as ReturnType<typeof setInterval>),
});

// Returns a Promise: the loader awaits it, so the weapon is back in its slot before reloading.
export function stop(): Promise<void> {
    return mod.stop();
}
