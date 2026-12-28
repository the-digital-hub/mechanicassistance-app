import type { TranslateOutcome } from '@/lib/video/translateCaption';

type Entry = { seq: number; original: string } & ({ state: 'pending' } | { state: 'done'; text: string } | { state: 'skipped'; reason: string });

/** What the caption bar shows for the newest line of the other person. */
export type CaptionView =
    /** Plain caption: not asked, skipped (busy, consent, unavailable) or not the other person's line. */
    | { kind: 'plain' }
    /** The newest line is translated. */
    | { kind: 'done'; translated: string }
    /** The newest line is on its way and nothing was translated before: its original with dots. */
    | { kind: 'pending' }
    /** The newest line is on its way: keep the last translated line, with its own original. */
    | { kind: 'previous'; original: string; translated: string };

export type TranslateFn = (appointmentId: string, line: { id: string; text: string; from: string; to: string }) => Promise<TranslateOutcome>;

/**
 * Keeps the translation of every caption line by its id. A response is kept even when a newer line arrived in the
 * meantime (with continuous speech the next line always comes before the answer): the screen asks for the line it is
 * showing, it is never thrown away because another one followed. Dev only: it logs when each line was received, sent and answered.
 */
export function createCaptionTranslator(translate: TranslateFn, onChange: () => void, now: () => number = Date.now, log: (m: string) => void = () => {}) {
    const entries = new Map<string, Entry>();
    let seq = 0;
    return {
        /** Sends the line at once; no render in between. */
        request(appointmentId: string, line: { id: string; text: string; from: string; to: string }): void {
            if (entries.has(line.id)) return;
            const mine = { seq: ++seq, original: line.text };
            entries.set(line.id, { ...mine, state: 'pending' });
            const sent = now();
            log(`[caption-translate] ${line.id} sent`);
            void translate(appointmentId, line).then((r) => {
                entries.set(line.id, 'text' in r ? { ...mine, state: 'done', text: r.text } : { ...mine, state: 'skipped', reason: r.skipped });
                log(`[caption-translate] ${line.id} answered after ${now() - sent} ms`);
                onChange();
            });
            // Keep the last 30 lines only.
            if (entries.size > 30) entries.delete(entries.keys().next().value as string);
        },
        /** The translated text, `'pending'` while it is on its way, or null (not asked, or skipped). */
        get(id: string): string | 'pending' | null {
            const e = entries.get(id);
            if (!e || e.state === 'skipped') return null;
            return e.state === 'pending' ? 'pending' : e.text;
        },
        /** What to show for `newestId`, the newest line of the other person; every translation stays paired with its own original. */
        view(newestId: string): CaptionView {
            const e = entries.get(newestId);
            if (!e || e.state === 'skipped') return { kind: 'plain' };
            if (e.state === 'done') return { kind: 'done', translated: e.text };
            let last: (Entry & { state: 'done' }) | null = null;
            entries.forEach((o) => {
                if (o.state === 'done' && o.seq < e.seq && (!last || o.seq > last.seq)) last = o as Entry & { state: 'done' };
            });
            const prev = last as (Entry & { state: 'done' }) | null;
            return prev ? { kind: 'previous', original: prev.original, translated: prev.text } : { kind: 'pending' };
        },
        clear(): void {
            entries.clear();
        },
    };
}
