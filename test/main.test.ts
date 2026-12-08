import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => {
    vi.useRealTimers();
    vi.resetModules();
});

describe('main entry point', () => {
    it('starts on load, ticks every second, and stop() ends the timer', async () => {
        vi.useFakeTimers();
        const logSpy = vi.spyOn(console, 'log').mockImplementation(() => undefined);
        const main = await import('../src/main');
        expect(logSpy).toHaveBeenCalledWith(expect.stringContaining('[PBZMOD] prologue-sanguine-replaces-wooden [INFO] started (v'));

        vi.advanceTimersByTime(1000);
        expect(logSpy).toHaveBeenCalledWith(expect.stringContaining('no player yet'));

        await main.stop();
        expect(logSpy).toHaveBeenCalledWith(expect.stringContaining('stopped after 1 tick(s)'));
        expect(vi.getTimerCount()).toBe(0);
    });
});
