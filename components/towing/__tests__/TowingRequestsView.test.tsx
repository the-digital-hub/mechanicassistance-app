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

jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush, replace: jest.fn(), back: jest.fn() }) }));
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
});
