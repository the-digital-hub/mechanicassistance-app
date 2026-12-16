import { fireEvent, render } from '@testing-library/react-native';
import React from 'react';

import { LocksmithRequestsView } from '../LocksmithRequestsView';

const mockReload = jest.fn();
const mockPush = jest.fn();
const mockOpenRequest = jest.fn();
const mockGoTo = jest.fn();
let mockTodo: { key: string; kind: string; route: { pathname: string } }[] = [];
let mockParams: { filter?: string } = {};
let mockFeed: { items: unknown[]; loading: boolean; failed: boolean; reload: () => Promise<void> };
let mockStatus: 'available' | 'busy' | 'offline' = 'available';
const mockChange = jest.fn();
const mockDismissed = new Set<string>();
const mockDismiss = jest.fn((id: string) => { mockDismissed.add(id); });

jest.mock('react-i18next', () => ({
    useTranslation: () => ({
        t: (key: string, o?: { distance?: string; defaultValue?: string }) => (o?.distance ? `${key}:${o.distance}` : key),
        i18n: { language: 'en' },
    }),
}));
jest.mock('expo-linear-gradient', () => ({ LinearGradient: 'LinearGradient' }));
jest.mock('@/components/ui/RoundedTabBar', () => ({ useTabBarInset: () => 0 }));
jest.mock('@expo/vector-icons', () => ({ Ionicons: 'Ionicons' }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/context/UserContext', () => ({ useUser: () => ({ user: { id: 'me' } }) }));
jest.mock('expo-router', () => ({
    useRouter: () => ({ back: jest.fn(), push: mockPush, replace: jest.fn() }),
    useLocalSearchParams: () => mockParams,
    useFocusEffect: jest.fn(),
}));
jest.mock('@/lib/locksmith/useLocksmithFeed', () => ({ useLocksmithFeed: () => mockFeed }));
jest.mock('@/lib/locksmith/useLocksmithAvailability', () => ({ useLocksmithAvailability: () => ({ status: mockStatus, updating: false, change: mockChange }) }));
jest.mock('@/lib/locksmith/useLocksmithQuoteGate', () => ({
    useLocksmithQuoteGate: () => ({ todo: mockTodo, tips: mockTodo, ready: mockTodo.length === 0, goTo: mockGoTo, openRequest: mockOpenRequest, summary: {} }),
}));
// The gate reads the locksmith's setup; here it is a stub, so the provider that scopes it needs nothing behind it.
jest.mock('@/lib/providers/vertical', () => ({ ProviderVerticalProvider: ({ children }: { children: React.ReactNode }) => children }));
jest.mock('@/lib/requests/dismissed', () => ({
    useDismissedRequests: () => ({ ids: mockDismissed, dismiss: mockDismiss, restore: jest.fn(), restoreAll: jest.fn() }),
}));
jest.mock('@/components/dashboard/UndoToast', () => ({ UndoToast: () => null }));
jest.mock('@/components/ui/EmptyStateIcon', () => ({ EmptyStateIcon: () => null }));
jest.mock('@/components/scheduled/RequestsFilterSheet', () => ({ RequestsFilterSheet: () => null }));

const REQUEST = {
    id: 'r1',
    userId: 'other',
    refCode: 'AS-LLL111',
    car: '2019 Kia Sportage',
    address: '1 Main St, Doral, FL',
    zip: '33166',
    distance: '3.2 mi',
    type: 'immediate',
    assistanceType: 'locksmith',
    locksmithDetails: { situation: 'locked_inside', lifeRiskDetected: true },
};

beforeEach(() => {
    jest.clearAllMocks();
    mockDismissed.clear();
    mockTodo = [];
    mockStatus = 'available';
    mockParams = {};
    mockFeed = { items: [], loading: false, failed: false, reload: mockReload };
});

describe('locksmith requests tab', () => {
    it('opens like the other tabs: badge, title and subtitle, and the empty state with nothing open', () => {
        const tree = render(<LocksmithRequestsView />);
        expect(tree.getByText('locksmithDashboard.tab.badge')).toBeTruthy();
        expect(tree.getByText('locksmithDashboard.tab.title')).toBeTruthy();
        expect(tree.getByText('locksmithDashboard.tab.subtitle')).toBeTruthy();
        expect(tree.getByTestId('locksmith-requests-empty')).toBeTruthy();
        expect(tree.getByText('locksmithDashboard.list.empty')).toBeTruthy();
        // Nothing to search or sort while the list is empty.
        expect(tree.queryByTestId('locksmith-requests-filters-button')).toBeNull();
    });

    it('says it is listening while the provider is available and nothing is open', () => {
        const tree = render(<LocksmithRequestsView />);
        expect(tree.getByText('locksmithDashboard.list.emptySub')).toBeTruthy();
        expect(tree.getByText('dashboard.mechanic.emptyFeedListening')).toBeTruthy();
        expect(tree.queryByTestId('locksmith-requests-status-banner')).toBeNull();
    });

    it('offers to go available when the provider is offline, and says nothing will reach them meanwhile', () => {
        mockStatus = 'offline';
        const tree = render(<LocksmithRequestsView />);
        expect(tree.getByTestId('locksmith-requests-status-banner')).toBeTruthy();
        expect(tree.getByText('locksmithDashboard.goOnline.offlineTitle')).toBeTruthy();
        expect(tree.getByText('locksmithDashboard.requests.emptyOffline')).toBeTruthy();
        expect(tree.queryByText('dashboard.mechanic.emptyFeedListening')).toBeNull();
        fireEvent.press(tree.getByTestId('locksmith-requests-go-available'));
        expect(mockChange).toHaveBeenCalledWith('available');
    });

    it('says the provider is busy when so, and still lists the open requests', () => {
        mockStatus = 'busy';
        mockFeed = { items: [REQUEST], loading: false, failed: false, reload: mockReload };
        const tree = render(<LocksmithRequestsView />);
        expect(tree.getByText('locksmithDashboard.goOnline.busyTitle')).toBeTruthy();
        expect(tree.getByText('2019 Kia Sportage')).toBeTruthy();
    });

    it('lists every open request as a card, tagging the provider\'s own and flagging someone who may be inside', () => {
        mockFeed = { items: [REQUEST, { id: 'mine', userId: 'me', car: 'My Own Car', assistanceType: 'locksmith', locksmithDetails: { situation: 'all_keys_lost', lifeRiskDetected: false } }], loading: false, failed: false, reload: mockReload };
        const tree = render(<LocksmithRequestsView />);
        expect(tree.getByText('2019 Kia Sportage')).toBeTruthy();
        expect(tree.getByText('My Own Car')).toBeTruthy();
        expect(tree.getByTestId('locksmith-request-own-mine')).toBeTruthy();
        expect(tree.queryByTestId('locksmith-request-own-r1')).toBeNull();
        expect(tree.getByTestId('locksmith-request-situation-r1').props.children).toBe('locksmith.situation.options.locked_inside.title');
        expect(tree.getByTestId('locksmith-request-risk-r1')).toBeTruthy();
        expect(tree.queryByTestId('locksmith-request-risk-mine')).toBeNull();
        expect(tree.getByTestId('locksmith-requests-filters-button')).toBeTruthy();
    });

    it('shows no situation row while the details are not known, without making one up', () => {
        mockFeed = { items: [{ id: 'r9', userId: 'other', car: 'Honda Civic', assistanceType: 'locksmith' }], loading: false, failed: false, reload: mockReload };
        const tree = render(<LocksmithRequestsView />);
        expect(tree.getByText('Honda Civic')).toBeTruthy();
        expect(tree.queryByTestId('locksmith-request-situation-r9')).toBeNull();
        expect(tree.queryByTestId('locksmith-request-risk-r9')).toBeNull();
    });

    it('keeps the street hidden: only the area and the zip show, with the distance', () => {
        mockFeed = { items: [REQUEST], loading: false, failed: false, reload: mockReload };
        const tree = render(<LocksmithRequestsView />);
        expect(tree.queryByText(/1 Main St/)).toBeNull();
        expect(tree.getByText('Doral, FL · 33166')).toBeTruthy();
        expect(tree.getByText('locksmithDashboard.list.away:3.2 mi')).toBeTruthy();
    });

    it('opens the request to quote it from the card\'s own button', () => {
        mockFeed = { items: [REQUEST], loading: false, failed: false, reload: mockReload };
        const tree = render(<LocksmithRequestsView />);
        expect(tree.getByText('dashboard.mechanic.viewRequest')).toBeTruthy();
        fireEvent.press(tree.getByTestId('locksmith-request-open-r1'));
        expect(mockOpenRequest).toHaveBeenCalledWith(expect.objectContaining({ id: 'r1' }));
    });

    it('says what keeps the provider from quoting, and the note takes them to the first thing missing', () => {
        mockTodo = [{ key: 'base', kind: 'todo', route: { pathname: '/locksmith-onboarding/base' } }];
        mockFeed = { items: [REQUEST], loading: false, failed: false, reload: mockReload };
        const tree = render(<LocksmithRequestsView />);
        expect(tree.getByText('towingDashboard.tips.base.title')).toBeTruthy();
        fireEvent.press(tree.getByTestId('locksmith-requests-blocked-note'));
        expect(mockGoTo).toHaveBeenCalledWith(mockTodo[0]);
        // They can still look: the request is there.
        expect(tree.getByText('2019 Kia Sportage')).toBeTruthy();
    });

    it('has no note, and no tabs, with the setup in order and nothing quoted', () => {
        mockFeed = { items: [REQUEST], loading: false, failed: false, reload: mockReload };
        const tree = render(<LocksmithRequestsView />);
        expect(tree.queryByTestId('locksmith-requests-blocked-note')).toBeNull();
        expect(tree.queryByText('assist.yourQuotes')).toBeNull();
    });

    describe('your quotes', () => {
        const QUOTED = { ...REQUEST, id: 'q1', car: 'Quoted Car', myQuote: { price: '85', status: 'submitted', eta: '20 min', createdAt: '2026-12-16T10:00:00Z' } };

        it('takes a request they already quoted out of the new ones and puts it under "Your quotes"', () => {
            mockFeed = { items: [REQUEST, QUOTED], loading: false, failed: false, reload: mockReload };
            const tree = render(<LocksmithRequestsView />);
            expect(tree.getByText('assist.newRequests')).toBeTruthy();
            expect(tree.getByText('assist.yourQuotes')).toBeTruthy();
            expect(tree.getByText('2019 Kia Sportage')).toBeTruthy();
            expect(tree.queryByText('Quoted Car')).toBeNull();
            fireEvent.press(tree.getByText('assist.yourQuotes'));
            expect(tree.getByText('Quoted Car')).toBeTruthy();
            expect(tree.getByTestId('locksmith-quote-amount-q1')).toBeTruthy();
            expect(tree.getByText('$85.00')).toBeTruthy();
            expect(tree.queryByText('2019 Kia Sportage')).toBeNull();
        });

        it('opens on the quotes when the Appointments summary sends the provider there', () => {
            mockParams = { filter: 'quotes' };
            mockFeed = { items: [QUOTED], loading: false, failed: false, reload: mockReload };
            const tree = render(<LocksmithRequestsView />);
            expect(tree.getByTestId('locksmith-requests-quotes')).toBeTruthy();
            expect(tree.getByText('$85.00')).toBeTruthy();
        });

        it('opens a quote\'s request as a locksmith one', () => {
            mockParams = { filter: 'quotes' };
            mockFeed = { items: [QUOTED], loading: false, failed: false, reload: mockReload };
            const tree = render(<LocksmithRequestsView />);
            fireEvent.press(tree.getByTestId('locksmith-quote-open-q1'));
            expect(mockPush).toHaveBeenCalledWith({ pathname: '/assist/q1', params: { requestId: 'q1', assistanceType: 'locksmith' } });
        });

        it('does not count a quote the owner already answered as waiting', () => {
            mockFeed = { items: [{ ...QUOTED, myQuote: { ...QUOTED.myQuote, status: 'rejected' } }], loading: false, failed: false, reload: mockReload };
            const tree = render(<LocksmithRequestsView />);
            expect(tree.queryByText('assist.yourQuotes')).toBeNull();
        });
    });

    it('hides a request with "Not interested"', () => {
        mockFeed = { items: [REQUEST], loading: false, failed: false, reload: mockReload };
        const tree = render(<LocksmithRequestsView />);
        fireEvent.press(tree.getByTestId('locksmith-request-skip-r1'));
        expect(mockDismiss).toHaveBeenCalledWith('r1');
    });

    it('does not list the requests already hidden', () => {
        mockDismissed.add('r1');
        mockFeed = { items: [REQUEST], loading: false, failed: false, reload: mockReload };
        const tree = render(<LocksmithRequestsView />);
        expect(tree.queryByText('2019 Kia Sportage')).toBeNull();
        expect(tree.getByTestId('locksmith-requests-empty')).toBeTruthy();
    });

    it('says when the list could not be loaded, and tapping it reads it again', () => {
        mockFeed = { items: [], loading: false, failed: true, reload: mockReload };
        const tree = render(<LocksmithRequestsView />);
        fireEvent.press(tree.getByTestId('locksmith-requests-load-failed'));
        expect(mockReload).toHaveBeenCalled();
    });

    it('shows the placeholders, not an empty state, while the first read is under way', () => {
        mockFeed = { items: [], loading: true, failed: false, reload: mockReload };
        const tree = render(<LocksmithRequestsView />);
        expect(tree.getByText('locksmithDashboard.tab.title')).toBeTruthy();
        expect(tree.queryByTestId('locksmith-requests-empty')).toBeNull();
    });
});
