import type { TranslateOutcome } from '@/lib/video/translateCaption';

type Entry = { state: 'pending' } | { state: 'done'; text: string } | { state: 'skipped'; reason: string };

export type TranslateFn = (appointmentId: string, line: { id: string; text: string; from: string; to: string }) => Promise<TranslateOutcome>;

/**
 * Keeps the translation of every caption line by its id. A response is kept even when a newer line arrived in the
 * meantime (with continuous speech the next line always comes before the answer): the screen asks for the line it is
 * showing, it is never thrown away because another one followed. Dev only: it logs when each line was received, sent and answered.
 */
export function createCaptionTranslator(translate: TranslateFn, onChange: () => void, now: () => number = Date.now, log: (m: string) => void = () => {}) {
    const entries = new Map<string, Entry>();
    return {
        /** Sends the line at once; no render in between. */
        request(appointmentId: string, line: { id: string; text: string; from: string; to: string }): void {
            if (entries.has(line.id)) return;
            entries.set(line.id, { state: 'pending' });
            const sent = now();
            log(`[caption-translate] ${line.id} sent`);
            void translate(appointmentId, line).then((r) => {
                entries.set(line.id, 'text' in r ? { state: 'done', text: r.text } : { state: 'skipped', reason: r.skipped });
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
        clear(): void {
            entries.clear();
        },
    };
}
