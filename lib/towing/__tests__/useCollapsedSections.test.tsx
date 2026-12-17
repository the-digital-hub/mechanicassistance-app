import { act, renderHook, waitFor } from '@testing-library/react-native';

import { useCollapsedSections } from '../useCollapsedSections';

const mockStore: Record<string, string> = {};
jest.mock('@react-native-async-storage/async-storage', () => ({
    __esModule: true,
    default: {
        getItem: jest.fn(async (k: string) => mockStore[k] ?? null),
        setItem: jest.fn(async (k: string, v: string) => { mockStore[k] = v; }),
    },
}));

beforeEach(() => {
    for (const k of Object.keys(mockStore)) delete mockStore[k];
});

describe('useCollapsedSections', () => {
    it('starts with every section open', () => {
        const { result } = renderHook(() => useCollapsedSections('u1'));
        expect(result.current.isCollapsed('coach')).toBe(false);
    });

    it('folds and opens a section, and writes the choice for the account', async () => {
        const { result } = renderHook(() => useCollapsedSections('u1'));
        act(() => result.current.toggle('coach'));
        expect(result.current.isCollapsed('coach')).toBe(true);
        expect(result.current.isCollapsed('week')).toBe(false);
        await waitFor(() => expect(mockStore['towing.dashboard.collapsed.v1.u1']).toBe('["coach"]'));
        act(() => result.current.toggle('coach'));
        expect(result.current.isCollapsed('coach')).toBe(false);
    });

    it('brings back what was folded the last time, per account', async () => {
        mockStore['towing.dashboard.collapsed.v1.u1'] = '["week","coach"]';
        const mine = renderHook(() => useCollapsedSections('u1'));
        await waitFor(() => expect(mine.result.current.isCollapsed('week')).toBe(true));
        expect(mine.result.current.isCollapsed('coach')).toBe(true);
        const other = renderHook(() => useCollapsedSections('u2'));
        expect(other.result.current.isCollapsed('week')).toBe(false);
    });

    it('ignores a stored value that is not a list', async () => {
        mockStore['towing.dashboard.collapsed.v1.u1'] = '{"coach":true}';
        const { result } = renderHook(() => useCollapsedSections('u1'));
        await new Promise((r) => setTimeout(r, 20));
        expect(result.current.isCollapsed('coach')).toBe(false);
    });
});
