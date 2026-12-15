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
});
