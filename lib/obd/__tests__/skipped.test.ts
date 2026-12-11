jest.mock('@react-native-async-storage/async-storage', () => {
    const store: Record<string, string> = {};
    return {
        getItem: jest.fn(async (k: string) => store[k] ?? null),
        setItem: jest.fn(async (k: string, v: string) => { store[k] = v; }),
        removeItem: jest.fn(async (k: string) => { delete store[k]; }),
    };
});

import { isObdSkipped, setObdSkipped } from '../skipped';

describe('the scanner report a technician will not upload', () => {
    it('is not skipped until it is chosen, per service', async () => {
        expect(await isObdSkipped('a1')).toBe(false);
        await setObdSkipped('a1', true);
        expect(await isObdSkipped('a1')).toBe(true);
        expect(await isObdSkipped('a2')).toBe(false);
    });

    it('can be reopened', async () => {
        await setObdSkipped('a3', true);
        await setObdSkipped('a3', false);
        expect(await isObdSkipped('a3')).toBe(false);
    });
});
