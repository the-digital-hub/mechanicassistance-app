import { fireEvent, render, waitFor } from '@testing-library/react-native';
import React from 'react';

import { type OnboardingSnapshot, summarize } from '@/lib/towing/onboardingEngine';
import { TowingDashboardView } from '../TowingDashboardView';

const mockChange = jest.fn();
const mockPush = jest.fn();
const mockReload = jest.fn();
const mockAlert = jest.fn();
let mockSnapshot: OnboardingSnapshot | null = null;
let mockFeed: { items: unknown[]; loading: boolean; failed: boolean; reload: () => Promise<void> };

jest.mock('expo-router', () => ({
    useRouter: () => ({ back: jest.fn(), push: mockPush, replace: jest.fn(), canGoBack: () => true }),
    Redirect: () => null,
    useFocusEffect: jest.fn(),
}));
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string, o?: { distance?: string }) => (o?.distance ? `${key}:${o.distance}` : key), i18n: { language: 'en' } }) }));
jest.mock('@/components/ui/RoundedTabBar', () => ({ useTabBarInset: () => 0 }));
jest.mock('@expo/vector-icons', () => ({ Ionicons: 'Ionicons' }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/context/UserContext', () => ({ useUser: () => ({ user: { id: 'me', name: 'Diego Mazza' } }) }));
let mockAppointments: unknown[] = [];
jest.mock('@/context/AppointmentsContext', () => ({
    useAppointments: () => ({ appointments: mockAppointments, getActiveRequests: () => mockAppointments.filter((a) => (a as { status: string }).status !== 'completed') }),
}));
jest.mock('@/components/ui/MechanicActiveJobCard', () => {
    const { Text } = require('react-native');
    return { MechanicActiveJobCard: ({ appointment }: { appointment: { id: string } }) => <Text>{`active-${appointment.id}`}</Text> };
});
jest.mock('expo-linear-gradient', () => ({ LinearGradient: 'LinearGradient' }));
// `mock`-prefixed so the factory may read it: a null snapshot is the plain summary the first tests use.
jest.mock('@/lib/towing/useTowingOnboarding', () => ({
    useTowingOnboarding: () => ({ snapshot: mockSnapshot, summary: mockSnapshot ? mockSummarize(mockSnapshot) : { stage: 'submitted_for_review', complianceStatus: 'pending_review', canSubmit: false } }),
}));
const mockSummarize = (snapshot: OnboardingSnapshot) => summarize(snapshot);
jest.mock('@/lib/towing/useTowingAvailability', () => ({ useTowingAvailability: () => ({ status: 'offline', updating: false, change: (...a: unknown[]) => mockChange(...a) }) }));
jest.mock('@/lib/towing/useTowingFeed', () => ({ useTowingFeed: () => mockFeed }));
jest.mock('@/lib/ui/appAlert', () => ({ appAlert: (...a: unknown[]) => mockAlert(...a) }));
let mockKpis: { earnedToday: number | null; week: { days: number[]; todayIdx: number; total: number } | null } = { earnedToday: 0, week: null };
jest.mock('@/lib/towing/useTowingKpis', () => ({ useTowingKpis: () => mockKpis }));
const mockStore: Record<string, string> = {};
jest.mock('@react-native-async-storage/async-storage', () => ({
    __esModule: true,
    default: {
        getItem: jest.fn(async (k: string) => mockStore[k] ?? null),
        setItem: jest.fn(async (k: string, v: string) => { mockStore[k] = v; }),
    },
}));

beforeEach(() => {
    jest.clearAllMocks();
    mockChange.mockResolvedValue(null);
    mockSnapshot = null;
    mockAppointments = [];
    mockKpis = { earnedToday: 0, week: null };
    for (const k of Object.keys(mockStore)) delete mockStore[k];
    mockFeed = { items: [], loading: false, failed: false, reload: mockReload };
});

describe('tow provider dashboard', () => {
    it('greets the provider by first name, shows the account stage and an empty feed', () => {
        const tree = render(<TowingDashboardView />);
        expect(tree.getByText('towingDashboard.readyToTow, Diego')).toBeTruthy();
        // Nothing is read about the business yet: no company line to invent.
        expect(tree.queryByTestId('towing-dashboard-company')).toBeNull();
        expect(tree.getByText('towingOnboarding.stage.submitted_for_review')).toBeTruthy();
        expect(tree.getByTestId('towing-dashboard-empty')).toBeTruthy();
    });

    it('offers the one-tap way to go online while not available, and the choices of availability', async () => {
        const tree = render(<TowingDashboardView />);
        expect(tree.getByTestId('towing-dashboard-go-online')).toBeTruthy();
        expect(tree.getByText('towingDashboard.goOnline.offlineTitle')).toBeTruthy();
        fireEvent.press(tree.getByTestId('towing-dashboard-go-online-button'));
        await waitFor(() => expect(mockChange).toHaveBeenCalledWith('available'));
    });

    it('counts the tows under way and the completed ones', () => {
        mockAppointments = [{ id: 'a1', status: 'accepted' }, { id: 'a2', status: 'completed', car: 'Kia', completedAt: '2026-12-01T10:00:00Z' }];
        const tree = render(<TowingDashboardView />);
        expect(tree.getByText('active-a1')).toBeTruthy();
        expect(tree.getByTestId('towing-dashboard-today')).toBeTruthy();
        expect(tree.getByTestId('towing-dashboard-recent')).toBeTruthy();
    });

    it('changes the availability, and explains a refusal', async () => {
        const tree = render(<TowingDashboardView />);
        fireEvent.press(tree.getByText('towingDashboard.availability.available'));
        await waitFor(() => expect(mockChange).toHaveBeenCalledWith('available'));
        expect(mockAlert).not.toHaveBeenCalled();
        mockChange.mockResolvedValueOnce('role');
        fireEvent.press(tree.getByText('towingDashboard.availability.busy'));
        await waitFor(() => expect(mockAlert).toHaveBeenCalledWith('towingDashboard.availability.errorTitle', 'towingDashboard.availability.errorRole'));
    });

    it('lists the open requests with vehicle, address and distance', () => {
        mockFeed = { items: [{ id: 'r1', refCode: 'AS-AAA111', car: '2019 Kia Sportage', address: '1 Main St, Doral, FL', distance: '3.2 mi' }], loading: false, failed: false, reload: mockReload };
        const tree = render(<TowingDashboardView />);
        expect(tree.getByText('2019 Kia Sportage')).toBeTruthy();
        expect(tree.queryByText(/1 Main St/)).toBeNull();
        expect(tree.getByText(/Doral, FL/)).toBeTruthy();
        expect(tree.getByText('towingDashboard.requests.away:3.2 mi')).toBeTruthy();
    });

    it('lists every open request, tagging the provider\'s own', () => {
        mockFeed = { items: [{ id: 'mine', userId: 'me', car: 'My Own Car' }, { id: 'r2', userId: 'other', car: 'Their Car' }], loading: false, failed: false, reload: mockReload };
        const tree = render(<TowingDashboardView />);
        expect(tree.getByText('My Own Car')).toBeTruthy();
        expect(tree.getByText('Their Car')).toBeTruthy();
        expect(tree.getByTestId('towing-request-own-mine')).toBeTruthy();
        expect(tree.queryByTestId('towing-request-own-r2')).toBeNull();
    });

    it('with one request shows just the card: no pager, no filter chips', () => {
        mockFeed = { items: [{ id: 'r1', userId: 'other', car: 'Only Car', type: 'immediate' }], loading: false, failed: false, reload: mockReload };
        const tree = render(<TowingDashboardView />);
        expect(tree.getByText('Only Car')).toBeTruthy();
        expect(tree.queryByTestId('towing-dashboard-pager')).toBeNull();
        expect(tree.queryByTestId('request-filter-immediate')).toBeNull();
    });

    it('with several requests puts them in a sideways pager with one dot each', () => {
        mockFeed = { items: [{ id: 'r1', userId: 'o', car: 'Car A', type: 'immediate' }, { id: 'r2', userId: 'o', car: 'Car B', type: 'immediate' }, { id: 'r3', userId: 'o', car: 'Car C', type: 'immediate' }], loading: false, failed: false, reload: mockReload };
        const tree = render(<TowingDashboardView />);
        expect(tree.getByTestId('towing-dashboard-pager')).toBeTruthy();
        expect(tree.getByText('Car A')).toBeTruthy();
        expect(tree.getByText('Car C')).toBeTruthy();
        expect(tree.getByTestId('towing-dashboard-pager-dots').props.accessibilityLabel).toBe('1 / 3');
        // Only one kind of request: nothing to filter by.
        expect(tree.queryByTestId('request-filter-immediate')).toBeNull();
    });

    it('filters by kind with chips when there are immediate and scheduled requests', () => {
        mockFeed = { items: [{ id: 'r1', userId: 'o', car: 'Now Car', type: 'immediate' }, { id: 'r2', userId: 'o', car: 'Later Car A', type: 'scheduled' }, { id: 'r3', userId: 'o', car: 'Later Car B', type: 'scheduled' }], loading: false, failed: false, reload: mockReload };
        const tree = render(<TowingDashboardView />);
        expect(tree.getByTestId('request-filter-immediate')).toBeTruthy();
        expect(tree.getByText('Now Car')).toBeTruthy();
        expect(tree.queryByText('Later Car A')).toBeNull();
        fireEvent.press(tree.getByTestId('request-filter-scheduled'));
        expect(tree.getByText('Later Car A')).toBeTruthy();
        expect(tree.getByText('Later Car B')).toBeTruthy();
        expect(tree.queryByText('Now Car')).toBeNull();
        expect(tree.getByTestId('towing-dashboard-pager-dots').props.accessibilityLabel).toBe('1 / 2');
    });

    it('lets the provider retry a failed load', () => {
        mockFeed = { items: [], loading: false, failed: true, reload: mockReload };
        const tree = render(<TowingDashboardView />);
        fireEvent.press(tree.getByTestId('towing-dashboard-load-failed'));
        expect(mockReload).toHaveBeenCalled();
    });

    it('opens the setup from the account card', () => {
        const tree = render(<TowingDashboardView />);
        fireEvent.press(tree.getByText('towingOnboarding.stage.submitted_for_review'));
        expect(mockPush).toHaveBeenCalledWith('/towing-onboarding');
    });

    const READY: OnboardingSnapshot = {
        userId: 'me',
        kyc: { status: 'Approved', identityVerified: true },
        organization: { id: 'o1', name: 'Tow Co', type: 'towing', membershipRole: 'org_admin', onboardingCompletedAt: '2026-12-01T00:00:00Z' },
        branchCount: 1,
        membersCount: 0,
        insurancePolicies: [{ id: 'i1', carrierName: 'Acme', policyNumber: 'P-1', expirationDate: '2099-01-01T00:00:00Z', insuranceVerified: true }],
        registeredDocuments: [],
        legalPolicies: { available: true, itemCount: 1, hasPending: false },
        connect: null,
    };

    it('names the company under the greeting, once the business is known', () => {
        mockSnapshot = READY;
        const tree = render(<TowingDashboardView />);
        expect(tree.getByText('towingDashboard.readyToTow, Diego')).toBeTruthy();
        expect(tree.getByTestId('towing-dashboard-company')).toBeTruthy();
        expect(tree.getByText('Tow Co')).toBeTruthy();
    });

    it('shows the money earned from tows today, and the week once there is some', () => {
        mockKpis = { earnedToday: 149.5, week: { days: [0, 149.5, 0, 0, 0, 0, 0], todayIdx: 1, total: 149.5 } };
        const tree = render(<TowingDashboardView />);
        // The same figure heads the Today block and the week's total.
        expect(tree.getAllByText('$149.50').length).toBe(2);
        expect(tree.getByTestId('towing-dashboard-week')).toBeTruthy();
    });

    it('does not show the week while nothing was earned in it', () => {
        mockKpis = { earnedToday: 0, week: { days: [0, 0, 0, 0, 0, 0, 0], todayIdx: 1, total: 0 } };
        const tree = render(<TowingDashboardView />);
        expect(tree.queryByTestId('towing-dashboard-week')).toBeNull();
    });

    it('shows how much of the setup is done while it is not complete, and leads to it', () => {
        mockSnapshot = { ...READY, branchCount: 0 };
        const tree = render(<TowingDashboardView />);
        expect(tree.getByTestId('towing-dashboard-progress')).toBeTruthy();
        expect(tree.getByText('towingDashboard.progress.steps')).toBeTruthy();
        fireEvent.press(tree.getByTestId('towing-dashboard-progress-cta'));
        expect(mockPush).toHaveBeenCalledWith('/towing-onboarding');
    });

    it('does not show the setup bar once everything is done', () => {
        mockSnapshot = READY;
        const tree = render(<TowingDashboardView />);
        expect(tree.queryByTestId('towing-dashboard-progress')).toBeNull();
    });

    it('shows the base the provider works from, and sends them to edit it', () => {
        mockSnapshot = { ...READY, branches: [{ id: 'b1', name: 'Doral Base', address: '1 Main St, Doral, FL', phone: null }] };
        const tree = render(<TowingDashboardView />);
        expect(tree.getByText('Doral Base')).toBeTruthy();
        expect(tree.getByText('1 Main St, Doral, FL')).toBeTruthy();
        fireEvent.press(tree.getByTestId('towing-dashboard-coverage-edit'));
        expect(mockPush).toHaveBeenCalledWith('/towing-onboarding/base?manage=1');
    });

    it('asks for a base when there is none', () => {
        mockSnapshot = { ...READY, branchCount: 0, branches: [] };
        const tree = render(<TowingDashboardView />);
        expect(tree.getByText('towingDashboard.coverage.noBase')).toBeTruthy();
        expect(tree.getByText('towingDashboard.coverage.add')).toBeTruthy();
    });

    it('lists the tips for more tows', () => {
        const tree = render(<TowingDashboardView />);
        expect(tree.getByText('towingDashboard.coach.available.title')).toBeTruthy();
        expect(tree.getByText('towingDashboard.coach.photos.body')).toBeTruthy();
    });

    it('folds a section with its title and opens it with the next tap', async () => {
        const tree = render(<TowingDashboardView />);
        expect(tree.getByText('towingDashboard.coach.available.title')).toBeTruthy();
        fireEvent.press(tree.getByText('towingDashboard.coach.title'));
        expect(tree.queryByText('towingDashboard.coach.available.title')).toBeNull();
        // The choice is written for the account.
        await waitFor(() => expect(Object.values(mockStore).some((v) => v.includes('coach'))).toBe(true));
        fireEvent.press(tree.getByText('towingDashboard.coach.title'));
        expect(tree.getByText('towingDashboard.coach.available.title')).toBeTruthy();
    });

    it('shows no tips when the account is in order', () => {
        mockSnapshot = READY;
        const tree = render(<TowingDashboardView />);
        expect(tree.queryByTestId('towing-dashboard-tips')).toBeNull();
    });

    it('lists what is left and sends each tip to its screen', () => {
        mockSnapshot = { ...READY, branchCount: 0, insurancePolicies: [{ ...READY.insurancePolicies[0], insuranceVerified: false }] };
        const tree = render(<TowingDashboardView />);
        expect(tree.getByText('towingDashboard.tips.base.title')).toBeTruthy();
        expect(tree.getByText('towingDashboard.tips.insuranceWait.title')).toBeTruthy();
        // The first card is the base (the order of the tips); its pill is the tap target of the card.
        fireEvent.press(tree.getAllByTestId('attention-cta')[0]);
        expect(mockPush).toHaveBeenCalledWith({ pathname: '/towing-onboarding/base' });
    });

    it('explains what is missing when a request is tapped, and leads to the first thing to do', () => {
        mockSnapshot = { ...READY, branchCount: 0 };
        mockFeed = { items: [{ id: 'r1', userId: 'other', car: 'Their Car' }], loading: false, failed: false, reload: mockReload };
        const tree = render(<TowingDashboardView />);
        fireEvent.press(tree.getByTestId('towing-request-open-r1'));
        const [title, message, buttons] = mockAlert.mock.calls[0];
        expect(title).toBe('towingDashboard.requests.blockedTitle');
        expect(message).toContain('towingDashboard.tips.base.title');
        buttons[0].onPress();
        expect(mockPush).toHaveBeenCalledWith({ pathname: '/towing-onboarding/base' });
    });

    it('opens the request when only the platform\'s review is left', () => {
        mockSnapshot = { ...READY, insurancePolicies: [{ ...READY.insurancePolicies[0], insuranceVerified: false }] };
        mockFeed = { items: [{ id: 'r1', type: 'immediate', assistanceType: 'towing', userId: 'other', car: 'Their Car', address: '1 Main St, Weston', zip: '33327' }], loading: false, failed: false, reload: mockReload };
        const tree = render(<TowingDashboardView />);
        fireEvent.press(tree.getByTestId('towing-request-open-r1'));
        expect(mockAlert).not.toHaveBeenCalled();
        expect(mockPush).toHaveBeenCalledWith(expect.objectContaining({
            pathname: '/assist/r1',
            params: expect.objectContaining({ requestId: 'r1', assistanceType: 'towing', car: 'Their Car', zip: '33327' }),
        }));
    });

    it('opens the request of a verified account too', () => {
        mockSnapshot = READY;
        mockFeed = { items: [{ id: 'r1', userId: 'other', car: 'Their Car' }], loading: false, failed: false, reload: mockReload };
        const tree = render(<TowingDashboardView />);
        fireEvent.press(tree.getByTestId('towing-request-open-r1'));
        expect(mockAlert).not.toHaveBeenCalled();
        expect(mockPush).toHaveBeenCalledWith(expect.objectContaining({ pathname: '/assist/r1' }));
    });
});
