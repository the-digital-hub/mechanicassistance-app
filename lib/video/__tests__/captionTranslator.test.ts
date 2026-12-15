import { createCaptionTranslator } from '../captionTranslator';

const line = (id: string) => ({ id, text: `t-${id}`, from: 'en', to: 'es' });

describe('createCaptionTranslator', () => {
    it('keeps an older response that arrives after a newer line was asked', async () => {
        const resolvers: Record<string, (v: { text: string }) => void> = {};
        const translate = jest.fn((_a: string, l: { id: string }) => new Promise<{ text: string }>((res) => { resolvers[l.id] = res; }));
        const onChange = jest.fn();
        const tr = createCaptionTranslator(translate as never, onChange);
        tr.request('a1', line('l1'));
        tr.request('a1', line('l2'));
        expect(tr.get('l1')).toBe('pending');
        resolvers.l2({ text: 'dos' });
        await Promise.resolve();
        resolvers.l1({ text: 'uno' });
        await new Promise((r) => setTimeout(r, 0));
        expect(tr.get('l1')).toBe('uno');
        expect(tr.get('l2')).toBe('dos');
        expect(onChange).toHaveBeenCalledTimes(2);
    });

    it('asks once per line and returns null for skipped or unknown lines', async () => {
        const translate = jest.fn().mockResolvedValue({ skipped: 'busy' });
        const tr = createCaptionTranslator(translate, () => {});
        tr.request('a1', line('l1'));
        tr.request('a1', line('l1'));
        await new Promise((r) => setTimeout(r, 0));
        expect(translate).toHaveBeenCalledTimes(1);
        expect(tr.get('l1')).toBeNull();
        expect(tr.get('nope')).toBeNull();
    });

    it('keeps the last translated line, with its own original, while the newest one is pending', async () => {
        const resolvers: Record<string, (v: { text: string } | { skipped: 'busy' }) => void> = {};
        const translate = jest.fn((_a: string, l: { id: string }) => new Promise<{ text: string } | { skipped: 'busy' }>((res) => { resolvers[l.id] = res; }));
        const tr = createCaptionTranslator(translate as never, () => {});
        tr.request('a1', line('l1'));
        expect(tr.view('l1')).toEqual({ kind: 'pending' });
        resolvers.l1({ text: 'uno' });
        await new Promise((r) => setTimeout(r, 0));
        tr.request('a1', line('l2'));
        expect(tr.view('l2')).toEqual({ kind: 'previous', original: 't-l1', translated: 'uno' });
        resolvers.l2({ text: 'dos' });
        await new Promise((r) => setTimeout(r, 0));
        expect(tr.view('l2')).toEqual({ kind: 'done', translated: 'dos' });
    });

    it('falls back to the plain caption when the newest line is skipped, and clear() forgets everything', async () => {
        const resolvers: Record<string, (v: { text: string } | { skipped: 'busy' }) => void> = {};
        const translate = jest.fn((_a: string, l: { id: string }) => new Promise<{ text: string } | { skipped: 'busy' }>((res) => { resolvers[l.id] = res; }));
        const tr = createCaptionTranslator(translate as never, () => {});
        tr.request('a1', line('l1'));
        resolvers.l1({ text: 'uno' });
        await new Promise((r) => setTimeout(r, 0));
        tr.request('a1', line('l2'));
        resolvers.l2({ skipped: 'busy' });
        await new Promise((r) => setTimeout(r, 0));
        expect(tr.view('l2')).toEqual({ kind: 'plain' });
        tr.clear();
        expect(tr.view('l1')).toEqual({ kind: 'plain' });
    });
});
