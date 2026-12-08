// Logging for the mod. Every line goes to loader.log through console.log/console.error,
// prefixed with "[PBZMOD] <mod id>" so it is easy to search for.
//
// The loader keeps log messages in a bounded ring buffer (about 256 messages, each one
// should stay short), so lines are queued here and written a few dozen at a time by flush().

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

/** Where finished lines go. In game this is `console`. */
export interface LogSink {
    log(line: string): void;
    error(line: string): void;
}

export interface LoggerOptions {
    /** Write debug lines too. Off by default. */
    debug?: boolean;
    /** Longest text per line before it is split. */
    maxLineLength?: number;
    /** Most lines kept waiting for flush(); older ones beyond this are dropped and counted. */
    maxQueue?: number;
}

export const DEFAULT_MAX_LINE_LENGTH = 400;
export const DEFAULT_MAX_QUEUE = 500;
export const DEFAULT_LINES_PER_FLUSH = 40;

interface QueuedLine {
    level: LogLevel;
    text: string;
}

export class Logger {
    private readonly queue: QueuedLine[] = [];
    private dropped = 0;
    private readonly debugEnabled: boolean;
    private readonly maxLineLength: number;
    private readonly maxQueue: number;

    constructor(
        private readonly modId: string,
        private readonly sink: LogSink,
        options: LoggerOptions = {},
    ) {
        this.debugEnabled = options.debug ?? false;
        this.maxLineLength = Math.max(20, options.maxLineLength ?? DEFAULT_MAX_LINE_LENGTH);
        this.maxQueue = Math.max(1, options.maxQueue ?? DEFAULT_MAX_QUEUE);
    }

    debug(message: string): void {
        if (this.debugEnabled) this.enqueue('debug', message);
    }

    info(message: string): void {
        this.enqueue('info', message);
    }

    warn(message: string): void {
        this.enqueue('warn', message);
    }

    error(message: string): void {
        this.enqueue('error', message);
    }

    /**
     * Logs a list as "label (n): a, b, c", split over several lines when long.
     * Each continuation line repeats the label with its part number.
     */
    list(level: LogLevel, label: string, items: readonly string[]): void {
        if (level === 'debug' && !this.debugEnabled) return;
        if (items.length === 0) {
            this.enqueue(level, `${label} (0): <empty>`);
            return;
        }
        const budget = Math.max(10, this.maxLineLength - label.length - 16);
        const parts: string[][] = [[]];
        let used = 0;
        for (const item of items) {
            const current = parts[parts.length - 1];
            const cost = item.length + (current.length > 0 ? 2 : 0);
            if (current.length > 0 && used + cost > budget) {
                parts.push([item]);
                used = item.length;
            } else {
                current.push(item);
                used += cost;
            }
        }
        if (parts.length === 1) {
            this.enqueue(level, `${label} (${items.length}): ${parts[0].join(', ')}`);
            return;
        }
        parts.forEach((part, i) => {
            this.enqueue(level, `${label} (${items.length}) [${i + 1}/${parts.length}]: ${part.join(', ')}`);
        });
    }

    /** Number of lines waiting to be written. */
    pending(): number {
        return this.queue.length;
    }

    /** Writes up to `maxLines` queued lines. Returns how many were written. */
    flush(maxLines: number = DEFAULT_LINES_PER_FLUSH): number {
        let written = 0;
        if (this.dropped > 0 && written < maxLines) {
            this.sink.log(this.format('warn', `log queue full, dropped ${this.dropped} line(s)`));
            this.dropped = 0;
            written++;
        }
        while (written < maxLines && this.queue.length > 0) {
            const line = this.queue.shift() as QueuedLine;
            const text = this.format(line.level, line.text);
            if (line.level === 'error') this.sink.error(text);
            else this.sink.log(text);
            written++;
        }
        return written;
    }

    private enqueue(level: LogLevel, message: string): void {
        for (const chunk of splitText(message, this.maxLineLength)) {
            if (this.queue.length >= this.maxQueue) {
                this.queue.shift();
                this.dropped++;
            }
            this.queue.push({ level, text: chunk });
        }
    }

    private format(level: LogLevel, text: string): string {
        return `[PBZMOD] ${this.modId} [${level.toUpperCase()}] ${text}`;
    }
}

/** Splits text into pieces no longer than `max`. Empty text gives one empty piece. */
export function splitText(text: string, max: number): string[] {
    if (text.length <= max) return [text];
    const pieces: string[] = [];
    for (let at = 0; at < text.length; at += max) pieces.push(text.slice(at, at + max));
    return pieces;
}

/** Turns anything thrown into a one-line message. */
export function describeError(error: unknown): string {
    if (error instanceof Error) return `${error.name}: ${error.message}`;
    return String(error);
}
