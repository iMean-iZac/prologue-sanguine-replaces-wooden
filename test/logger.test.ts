import { describe, expect, it } from 'vitest';
import { describeError, Logger, LogSink, splitText } from '../src/logger';

function memorySink(): LogSink & { out: string[]; err: string[] } {
    const out: string[] = [];
    const err: string[] = [];
    return { out, err, log: (l) => out.push(l), error: (l) => err.push(l) };
}

describe('Logger', () => {
    it('prefixes lines with the mod id and level', () => {
        const sink = memorySink();
        const log = new Logger('my-mod', sink);
        log.info('hello');
        log.warn('careful');
        log.flush();
        expect(sink.out).toEqual(['[PBZMOD] my-mod [INFO] hello', '[PBZMOD] my-mod [WARN] careful']);
    });

    it('sends errors to the error sink', () => {
        const sink = memorySink();
        const log = new Logger('m', sink);
        log.error('bad');
        log.flush();
        expect(sink.err).toEqual(['[PBZMOD] m [ERROR] bad']);
        expect(sink.out).toEqual([]);
    });

    it('drops debug lines unless debug is on', () => {
        const quiet = memorySink();
        const q = new Logger('m', quiet);
        q.debug('hidden');
        q.list('debug', 'hidden list', ['a']);
        q.flush();
        expect(quiet.out).toEqual([]);

        const loud = memorySink();
        const l = new Logger('m', loud, { debug: true });
        l.debug('shown');
        l.flush();
        expect(loud.out).toEqual(['[PBZMOD] m [DEBUG] shown']);
    });

    it('queues lines until flush and writes at most maxLines per flush', () => {
        const sink = memorySink();
        const log = new Logger('m', sink);
        for (let i = 0; i < 5; i++) log.info(`line ${i}`);
        expect(sink.out).toHaveLength(0);
        expect(log.pending()).toBe(5);
        expect(log.flush(2)).toBe(2);
        expect(log.pending()).toBe(3);
        expect(log.flush()).toBe(3);
        expect(sink.out.map((l) => l.split('] ').pop())).toEqual(['line 0', 'line 1', 'line 2', 'line 3', 'line 4']);
    });

    it('splits long messages into several lines', () => {
        const sink = memorySink();
        const log = new Logger('m', sink, { maxLineLength: 20 });
        log.info('x'.repeat(45));
        log.flush();
        expect(sink.out).toHaveLength(3);
    });

    it('drops the oldest lines when the queue is full and reports how many', () => {
        const sink = memorySink();
        const log = new Logger('m', sink, { maxQueue: 3 });
        for (let i = 0; i < 5; i++) log.info(`line ${i}`);
        log.flush(10);
        expect(sink.out[0]).toBe('[PBZMOD] m [WARN] log queue full, dropped 2 line(s)');
        expect(sink.out.slice(1).map((l) => l.split('] ').pop())).toEqual(['line 2', 'line 3', 'line 4']);
    });

    it('writes nothing when flush gets zero lines', () => {
        const sink = memorySink();
        const log = new Logger('m', sink, { maxQueue: 1 });
        log.info('a');
        log.info('b');
        expect(log.flush(0)).toBe(0);
        expect(sink.out).toEqual([]);
    });

    describe('list', () => {
        it('logs an empty list explicitly', () => {
            const sink = memorySink();
            const log = new Logger('m', sink);
            log.list('info', 'abilities', []);
            log.flush();
            expect(sink.out).toEqual(['[PBZMOD] m [INFO] abilities (0): <empty>']);
        });

        it('logs a short list on one line', () => {
            const sink = memorySink();
            const log = new Logger('m', sink);
            log.list('warn', 'abilities', ['A', 'B']);
            log.flush();
            expect(sink.out).toEqual(['[PBZMOD] m [WARN] abilities (2): A, B']);
        });

        it('splits a long list into numbered parts without losing items', () => {
            const sink = memorySink();
            const log = new Logger('m', sink, { maxLineLength: 60 });
            const items = Array.from({ length: 12 }, (_, i) => `GA_Hun_X_${i}`);
            log.list('info', 'abilities', items);
            log.flush();
            expect(sink.out.length).toBeGreaterThan(1);
            sink.out.forEach((line, i) => expect(line).toContain(`abilities (12) [${i + 1}/${sink.out.length}]: `));
            const joined = sink.out.map((l) => l.split(']: ')[1]).join(', ').split(', ');
            expect(joined).toEqual(items);
        });
    });
});

describe('splitText', () => {
    it('keeps short text whole', () => {
        expect(splitText('abc', 5)).toEqual(['abc']);
        expect(splitText('', 5)).toEqual(['']);
    });
    it('cuts long text into pieces of at most max characters', () => {
        expect(splitText('abcdefg', 3)).toEqual(['abc', 'def', 'g']);
    });
});

describe('describeError', () => {
    it('formats Error objects with name and message', () => {
        expect(describeError(new TypeError('nope'))).toBe('TypeError: nope');
    });
    it('formats anything else with String()', () => {
        expect(describeError('raw')).toBe('raw');
        expect(describeError(42)).toBe('42');
    });
});
