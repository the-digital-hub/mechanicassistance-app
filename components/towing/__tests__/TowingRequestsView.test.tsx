import { fireEvent, render } from '@testing-library/react-native';
import React from 'react';

import { TowingRequestsView } from '../TowingRequestsView';

const mockOpen = jest.fn();
const mockChange = jest.fn();
const mockReload = jest.fn();
let mockFeed: { items: unknown[]; loading: boolean; failed: boolean; reload: () => Promise<void> };
let mockStatus = 'available';
let mockTodo: { key: string; route: string }[] = [];
const mockDismissed = new Set<string>();
const mockDismiss = jest.fn((id: string) => { mockDismissed.add(id); });
const mockPush = jest.fn();

let mockParams: { filter?: string } = {};
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush, replace: jest.fn(), back: jest.fn() }), useLocalSearchParams: () => mockParams }));
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string, o?: { distance?: string }) => (o?.distance ? `${key}:${o.distance}` : key), i18n: { language: 'en' } }) }));
jest.mock('expo-linear-gradient', () => ({ LinearGradient: 'LinearGradient' }));
jest.mock('@/components/ui/RoundedTabBar', () => ({ useTabBarInset: () => 0 }));
jest.mock('@expo/vector-icons', () => ({ Ionicons: 'Ionicons' }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/context/UserContext', () => ({ useUser: () => ({ user: { id: 'me' } }) }));
jest.mock('@/lib/towing/useTowingFeed', () => ({ useTowingFeed: () => mockFeed }));
jest.mock('@/lib/towing/useTowingAvailability', () => ({ useTowingAvailability: () => ({ status: mockStatus, updating: false, change: mockChange }) }));
jest.mock('@/lib/towing/useQuoteGate', () => ({
    useQuoteGate: () => ({ openRequest: mockOpen, todo: mockTodo, goTo: (tip: { route: string }) => mockPush(tip.route) }),
}));
jest.mock('@/lib/requests/dismissed', () => ({
    useDismissedRequests: () => ({ ids: mockDismissed, dismiss: mockDismiss, restore: jest.fn(), restoreAll: jest.fn() }),
}));
jest.mock('@/components/dashboard/UndoToast', () => ({ UndoToast: () => null }));
jest.mock('@/components/ui/EmptyStateIcon', () => ({ EmptyStateIcon: () => null }));
jest.mock('@/components/scheduled/RequestsFilterSheet', () => ({ RequestsFilterSheet: () => null }));

const REQUEST = { id: 'r1', userId: 'other', refCode: 'AS-AAA111', car: '2019 Kia Sportage', address: '1 Main St, Doral, FL', zip: '33166', distance: '3.2 mi', type: 'immediate' };

beforeEach(() => {
    jest.clearAllMocks();
    mockDismissed.clear();
    mockParams = {};
    mockStatus = 'available';
    mockTodo = [];
    mockFeed = { items: [], loading: false, failed: false, reload: mockReload };
});

describe('tow requests tab', () => {
    it('opens like the technician\'s tab: badge, title and subtitle', () => {
        const tree = render(<TowingRequestsView />);
        expect(tree.getByText('towingDashboard.tab.badge')).toBeTruthy();
        expect(tree.getByText('towingDashboard.tab.title')).toBeTruthy();
        expect(tree.getByText('towingDashboard.tab.subtitle')).toBeTruthy();
        expect(tree.getByTestId('towing-requests-empty')).toBeTruthy();
    });

    it('lists every open request as a card, tagging the provider\'s own', () => {
        mockFeed = { items: [REQUEST, { id: 'mine', userId: 'me', car: 'My Own Car' }], loading: false, failed: false, reload: mockReload };
        const tree = render(<TowingRequestsView />);
        expect(tree.getByText('2019 Kia Sportage')).toBeTruthy();
        expect(tree.getByText('My Own Car')).toBeTruthy();
        expect(tree.getByTestId('towing-request-own-mine')).toBeTruthy();
        expect(tree.queryByTestId('towing-request-own-r1')).toBeNull();
    });

    it('does not repeat the zip when the address already ends with it', () => {
        mockFeed = { items: [{ ...REQUEST, address: '920 Golden Cane Dr, Weston, FL 33327', zip: '33327' }], loading: false, failed: false, reload: mockReload };
        const tree = render(<TowingRequestsView />);
        expect(tree.getByText('Weston, FL 33327')).toBeTruthy();
    });

    it('keeps the street hidden: only the city, state and zip show', () => {
        mockFeed = { items: [REQUEST], loading: false, failed: false, reload: mockReload };
        const tree = render(<TowingRequestsView />);
        expect(tree.queryByText(/1 Main St/)).toBeNull();
        expect(tree.getByText('Doral, FL · 33166')).toBeTruthy();
    });

    it('hands "View request" to the quote gate', () => {
        mockFeed = { items: [REQUEST], loading: false, failed: false, reload: mockReload };
        const tree = render(<TowingRequestsView />);
        fireEvent.press(tree.getByTestId('towing-request-open-r1'));
        expect(mockOpen).toHaveBeenCalledWith(REQUEST);
    });

    it('hides a request with the X and with "Not interested"', () => {
        mockFeed = { items: [REQUEST, { ...REQUEST, id: 'r2', car: 'Other Car' }], loading: false, failed: false, reload: mockReload };
        const tree = render(<TowingRequestsView />);
        fireEvent.press(tree.getAllByTestId('request-dismiss')[0]);
        expect(mockDismiss).toHaveBeenCalledWith('r1');
        fireEvent.press(tree.getByTestId('towing-request-skip-r2'));
        expect(mockDismiss).toHaveBeenCalledWith('r2');
    });

    it('does not list a hidden request', () => {
        mockDismissed.add('r1');
        mockFeed = { items: [REQUEST], loading: false, failed: false, reload: mockReload };
        const tree = render(<TowingRequestsView />);
        expect(tree.queryByText('2019 Kia Sportage')).toBeNull();
    });

    it('searches by vehicle', () => {
        mockFeed = { items: [REQUEST, { ...REQUEST, id: 'r2', car: 'Honda Civic' }], loading: false, failed: false, reload: mockReload };
        const tree = render(<TowingRequestsView />);
        fireEvent.changeText(tree.getByPlaceholderText('towingDashboard.tab.searchPlaceholder'), 'honda');
        expect(tree.queryByText('2019 Kia Sportage')).toBeNull();
        expect(tree.getByText('Honda Civic')).toBeTruthy();
    });

    it('offers the one-tap way to go available while not available', () => {
        mockStatus = 'offline';
        const tree = render(<TowingRequestsView />);
        expect(tree.getByTestId('towing-requests-status-banner')).toBeTruthy();
        fireEvent.press(tree.getByTestId('towing-requests-go-available'));
        expect(mockChange).toHaveBeenCalledWith('available');
    });

    it('says what keeps the provider from quoting and takes them to it', () => {
        mockTodo = [{ key: 'base', route: '/towing-onboarding/base' }];
        const tree = render(<TowingRequestsView />);
        expect(tree.getByText('towingDashboard.tips.base.title')).toBeTruthy();
        fireEvent.press(tree.getByTestId('towing-requests-blocked-note'));
        expect(mockPush).toHaveBeenCalledWith('/towing-onboarding/base');
    });

    it('lets the provider retry a failed load', () => {
        mockFeed = { items: [], loading: false, failed: true, reload: mockReload };
        const tree = render(<TowingRequestsView />);
        fireEvent.press(tree.getByTestId('towing-requests-load-failed'));
        expect(mockReload).toHaveBeenCalled();
    });
    describe('your quotes', () => {
        const QUOTED = { ...REQUEST, id: 'q1', refCode: 'AS-QQQ111', car: '2008 Hummer H2', myQuote: { price: '300.00', eta: '30 min', status: 'submitted', createdAt: '2026-12-16T16:55:42.015Z' } };

        it('has no tabs until a quote is sent', () => {
            mockFeed = { items: [REQUEST], loading: false, failed: false, reload: mockReload };
            const tree = render(<TowingRequestsView />);
            expect(tree.queryByText('assist.yourQuotes')).toBeNull();
        });

        it('moves a quoted request out of the new ones and into "Your quotes"', () => {
            mockFeed = { items: [REQUEST, QUOTED], loading: false, failed: false, reload: mockReload };
            const tree = render(<TowingRequestsView />);
            expect(tree.getByText('assist.yourQuotes')).toBeTruthy();
            expect(tree.getByTestId('towing-request-r1')).toBeTruthy();
            expect(tree.queryByTestId('towing-request-q1')).toBeNull();
            fireEvent.press(tree.getByText('assist.yourQuotes'));
            expect(tree.getByTestId('tow-quote-q1')).toBeTruthy();
            expect(tree.queryByTestId('towing-request-r1')).toBeNull();
            expect(tree.getByText('$300.00')).toBeTruthy();
        });

        it('opens on the quotes when sent there (the Appointments summary)', () => {
            mockParams = { filter: 'quotes' };
            mockFeed = { items: [QUOTED], loading: false, failed: false, reload: mockReload };
            const tree = render(<TowingRequestsView />);
            expect(tree.getByTestId('tow-quote-q1')).toBeTruthy();
        });

        it('opens the quoted request without going through the quote gate', () => {
            mockFeed = { items: [QUOTED], loading: false, failed: false, reload: mockReload };
            mockParams = { filter: 'quotes' };
            const tree = render(<TowingRequestsView />);
            fireEvent.press(tree.getByTestId('tow-quote-open-q1'));
            expect(mockOpen).not.toHaveBeenCalled();
            expect(mockPush).toHaveBeenCalledWith(expect.objectContaining({ pathname: '/assist/q1' }));
        });
    });
});
