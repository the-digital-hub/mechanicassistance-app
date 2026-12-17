import { fireEvent, render, waitFor } from '@testing-library/react-native';
import React from 'react';

import { type OnboardingSnapshot, summarize } from '@/lib/towing/onboardingEngine';
import { LocksmithDashboardView } from '../LocksmithDashboardView';

const mockChange = jest.fn();
const mockPush = jest.fn();
const mockReload = jest.fn();
const mockAlert = jest.fn();
const mockDismiss = jest.fn();
let mockStatus = 'offline';
let mockSnapshot: OnboardingSnapshot | null = null;
let mockFeed: { items: unknown[]; loading: boolean; failed: boolean; reload: () => Promise<void> };
let mockAppointments: unknown[] = [];
let mockKpis: { earnedToday: number | null; week: { days: number[]; todayIdx: number; total: number } | null } = { earnedToday: 0, week: null };

jest.mock('expo-router', () => ({
    useRouter: () => ({ back: jest.fn(), push: mockPush, replace: jest.fn(), canGoBack: () => true }),
    Redirect: () => null,
    useFocusEffect: jest.fn(),
}));
jest.mock('react-i18next', () => ({
    useTranslation: () => ({ t: (key: string, o?: { distance?: string }) => (o?.distance ? `${key}:${o.distance}` : key), i18n: { language: 'en' } }),
}));
jest.mock('@/components/ui/RoundedTabBar', () => ({ useTabBarInset: () => 0 }));
jest.mock('@expo/vector-icons', () => ({ Ionicons: 'Ionicons' }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('expo-linear-gradient', () => ({ LinearGradient: 'LinearGradient' }));
jest.mock('@/context/UserContext', () => ({ useUser: () => ({ user: { id: 'me', name: 'Diego Mazza' } }) }));
jest.mock('@/context/AppointmentsContext', () => ({
    useAppointments: () => ({ appointments: mockAppointments, getActiveRequests: () => mockAppointments.filter((a) => (a as { status: string }).status !== 'completed') }),
}));
jest.mock('@/components/ui/MechanicActiveJobCard', () => {
    const { Text } = require('react-native');
    return { MechanicActiveJobCard: ({ appointment }: { appointment: { id: string } }) => <Text>{`active-${appointment.id}`}</Text> };
});
jest.mock('@/lib/dao/TowingProviderDAO', () => ({ towingProviderDAO: {}, locksmithProviderDAO: {} }));
const mockSummarize = (snapshot: OnboardingSnapshot) => summarize(snapshot);
jest.mock('@/lib/towing/useTowingOnboarding', () => ({
    useTowingOnboarding: () => ({ snapshot: mockSnapshot, summary: mockSnapshot ? mockSummarize(mockSnapshot) : { stage: 'not_started', complianceStatus: 'not_started', canSubmit: false } }),
}));
jest.mock('@/lib/locksmith/useLocksmithAvailability', () => ({ useLocksmithAvailability: () => ({ status: mockStatus, updating: false, change: (...a: unknown[]) => mockChange(...a) }) }));
jest.mock('@/lib/locksmith/useLocksmithFeed', () => ({ useLocksmithFeed: () => mockFeed }));
jest.mock('@/lib/requests/dismissed', () => ({
    useDismissedRequests: () => ({ ids: new Set<string>(), dismiss: (...a: unknown[]) => mockDismiss(...a), restore: jest.fn(), restoreAll: jest.fn() }),
}));
jest.mock('@/lib/towing/useTowingKpis', () => ({ useTowingKpis: () => mockKpis }));
jest.mock('@/lib/ui/appAlert', () => ({ appAlert: (...a: unknown[]) => mockAlert(...a) }));
const mockStore: Record<string, string> = {};
jest.mock('@react-native-async-storage/async-storage', () => ({
    __esModule: true,
    default: {
        getItem: jest.fn(async (k: string) => mockStore[k] ?? null),
        setItem: jest.fn(async (k: string, v: string) => { mockStore[k] = v; }),
    },
}));

const FUTURE = '2099-01-01T00:00:00Z';
const READY: OnboardingSnapshot = {
    userId: 'me',
    kyc: { status: 'Approved', identityVerified: true },
    organization: { id: 'l1', name: 'Key Co', type: 'locksmith', membershipRole: 'org_admin', onboardingCompletedAt: '2026-12-01T00:00:00Z' },
    branchCount: 1,
    membersCount: 0,
    insurancePolicies: [{ id: 'i1', carrierName: 'Acme', policyNumber: 'P-1', expirationDate: FUTURE, insuranceVerified: true }],
    registeredDocuments: [],
    legalPolicies: { available: true, itemCount: 1, hasPending: false },
    connect: null,
};
const request = (id: string, extra: Record<string, unknown> = {}) => ({ id, userId: 'owner', car: `Car ${id}`, assistanceType: 'locksmith', type: 'immediate', ...extra });

beforeEach(() => {
    jest.clearAllMocks();
    mockChange.mockResolvedValue(null);
    mockStatus = 'offline';
    mockSnapshot = null;
    mockAppointments = [];
    mockKpis = { earnedToday: 0, week: null };
    for (const k of Object.keys(mockStore)) delete mockStore[k];
    mockFeed = { items: [], loading: false, failed: false, reload: mockReload };
});

describe('the locksmith provider dashboard', () => {
    it('greets the provider by first name, with no company line while nothing is known about the business', () => {
        const tree = render(<LocksmithDashboardView />);
        expect(tree.getByText('locksmithDashboard.ready, Diego')).toBeTruthy();
        expect(tree.queryByTestId('locksmith-dashboard-company')).toBeNull();
    });

    it('names the company next to the person', () => {
        mockSnapshot = READY;
        const tree = render(<LocksmithDashboardView />);
        expect(tree.getByText('Key Co')).toBeTruthy();
        expect(tree.getByTestId('locksmith-dashboard-company')).toBeTruthy();
    });

    describe('the setup', () => {
        it('shows how much of it is done while it is not complete, and leads to the locksmith one', () => {
            mockSnapshot = { ...READY, branchCount: 0 };
            const tree = render(<LocksmithDashboardView />);
            expect(tree.getByTestId('locksmith-dashboard-progress')).toBeTruthy();
            fireEvent.press(tree.getByTestId('locksmith-dashboard-progress-cta'));
            expect(mockPush).toHaveBeenCalledWith('/locksmith-onboarding');
        });

        it('does not show the bar once everything is done', () => {
            mockSnapshot = READY;
            const tree = render(<LocksmithDashboardView />);
            expect(tree.queryByTestId('locksmith-dashboard-progress')).toBeNull();
        });

        it('says where the account stands and opens the setup from the last row', () => {
            const tree = render(<LocksmithDashboardView />);
            expect(tree.getByText('locksmithOnboarding.stage.not_started')).toBeTruthy();
            fireEvent.press(tree.getByTestId('locksmith-dashboard-setup'));
            expect(mockPush).toHaveBeenCalledWith('/locksmith-onboarding');
        });
    });

    describe('availability', () => {
        it('offers the one-tap way to go online while not available, with the choices of availability', async () => {
            const tree = render(<LocksmithDashboardView />);
            expect(tree.getByTestId('locksmith-dashboard-go-online')).toBeTruthy();
            expect(tree.getByText('locksmithDashboard.goOnline.offlineTitle')).toBeTruthy();
            expect(tree.getByTestId('locksmith-dashboard-availability')).toBeTruthy();
            fireEvent.press(tree.getByTestId('locksmith-dashboard-go-online-button'));
            await waitFor(() => expect(mockChange).toHaveBeenCalledWith('available'));
        });

        it('says "busy" when they are busy', () => {
            mockStatus = 'busy';
            const tree = render(<LocksmithDashboardView />);
            expect(tree.getByText('locksmithDashboard.goOnline.busyTitle')).toBeTruthy();
        });

        it('hides the offer once they are available', () => {
            mockStatus = 'available';
            const tree = render(<LocksmithDashboardView />);
            expect(tree.queryByTestId('locksmith-dashboard-go-online')).toBeNull();
            expect(tree.queryByTestId('locksmith-dashboard-availability')).toBeNull();
            expect(tree.getByText('locksmithDashboard.nudge.lookout')).toBeTruthy();
        });

        it('changes the availability, and explains a refusal', async () => {
            const tree = render(<LocksmithDashboardView />);
            fireEvent.press(tree.getByText('locksmithDashboard.availability.available'));
            await waitFor(() => expect(mockChange).toHaveBeenCalledWith('available'));
            expect(mockAlert).not.toHaveBeenCalled();
            mockChange.mockResolvedValueOnce('role');
            fireEvent.press(tree.getByText('locksmithDashboard.availability.busy'));
            await waitFor(() => expect(mockAlert).toHaveBeenCalledWith('locksmithDashboard.availability.errorTitle', 'locksmithDashboard.availability.errorRole'));
        });
    });

    describe('the new requests', () => {
        it('shows the empty state when nothing is open, listening only while available', () => {
            mockStatus = 'available';
            const tree = render(<LocksmithDashboardView />);
            expect(tree.getByTestId('locksmith-dashboard-empty')).toBeTruthy();
            expect(tree.getByText('locksmithDashboard.requests.empty')).toBeTruthy();
            expect(tree.getByText('locksmithDashboard.requests.emptySub')).toBeTruthy();
            expect(tree.getByText('dashboard.mechanic.emptyFeedListening')).toBeTruthy();
        });

        it('says the requests do not reach them while they are offline', () => {
            const tree = render(<LocksmithDashboardView />);
            expect(tree.getByText('locksmithDashboard.requests.emptyOffline')).toBeTruthy();
            expect(tree.queryByText('dashboard.mechanic.emptyFeedListening')).toBeNull();
        });

        it('lists a single open request as a card, with no pager', () => {
            mockFeed = { items: [request('r1', { locksmithDetails: { situation: 'locked_inside', lifeRiskDetected: true } })], loading: false, failed: false, reload: mockReload };
            const tree = render(<LocksmithDashboardView />);
            expect(tree.getByText('Car r1')).toBeTruthy();
            expect(tree.getByTestId('locksmith-request-risk-r1')).toBeTruthy();
            expect(tree.queryByTestId('locksmith-dashboard-pager')).toBeNull();
            expect(tree.getByText('locksmithDashboard.requests.waitingCaption')).toBeTruthy();
        });

        it('puts several in a pager you swipe sideways, with its dots', () => {
            mockFeed = { items: [request('a'), request('b'), request('c')], loading: false, failed: false, reload: mockReload };
            const tree = render(<LocksmithDashboardView />);
            expect(tree.getByTestId('locksmith-dashboard-pager')).toBeTruthy();
            expect(tree.getByText('Car a')).toBeTruthy();
            expect(tree.getByText('Car c')).toBeTruthy();
            expect(tree.getByTestId('locksmith-dashboard-pager-dots').props.accessibilityLabel).toBe('1 / 3');
            // Only one kind of request: nothing to filter by.
            expect(tree.queryByTestId('request-filter-immediate')).toBeNull();
        });

        it('filters by kind with chips when there are immediate and scheduled requests', () => {
            mockFeed = {
                items: [request('r1', { car: 'Now Car' }), request('r2', { car: 'Later Car A', type: 'scheduled' }), request('r3', { car: 'Later Car B', type: 'scheduled' })],
                loading: false,
                failed: false,
                reload: mockReload,
            };
            const tree = render(<LocksmithDashboardView />);
            expect(tree.getByTestId('request-filter-immediate')).toBeTruthy();
            expect(tree.getByText('Now Car')).toBeTruthy();
            expect(tree.queryByText('Later Car A')).toBeNull();
            fireEvent.press(tree.getByTestId('request-filter-scheduled'));
            expect(tree.getByText('Later Car A')).toBeTruthy();
            expect(tree.getByText('Later Car B')).toBeTruthy();
            expect(tree.queryByText('Now Car')).toBeNull();
            expect(tree.getByTestId('locksmith-dashboard-pager-dots').props.accessibilityLabel).toBe('1 / 2');
        });

        it('shows six at most and points to the Requests tab for the rest', () => {
            mockFeed = { items: Array.from({ length: 8 }, (_, i) => request(`r${i}`)), loading: false, failed: false, reload: mockReload };
            const tree = render(<LocksmithDashboardView />);
            expect(tree.getByTestId('locksmith-dashboard-pager-dots').props.accessibilityLabel).toBe('1 / 6');
            fireEvent.press(tree.getByText('locksmithDashboard.requests.seeAll'));
            expect(mockPush).toHaveBeenCalledWith('/(tabs)/assist');
        });

        it('opens a request to quote it, as a locksmith one, when the setup is in order', () => {
            mockSnapshot = READY;
            mockFeed = { items: [request('r1')], loading: false, failed: false, reload: mockReload };
            const tree = render(<LocksmithDashboardView />);
            fireEvent.press(tree.getByTestId('locksmith-request-open-r1'));
            expect(mockPush).toHaveBeenCalledWith(expect.objectContaining({ pathname: '/assist/r1', params: expect.objectContaining({ requestId: 'r1', assistanceType: 'locksmith' }) }));
        });

        it('says what is missing instead of opening the request while a step of the setup is still theirs to do', () => {
            mockSnapshot = { ...READY, branchCount: 0 };
            mockFeed = { items: [request('r1')], loading: false, failed: false, reload: mockReload };
            const tree = render(<LocksmithDashboardView />);
            fireEvent.press(tree.getByTestId('locksmith-request-open-r1'));
            expect(mockPush).not.toHaveBeenCalled();
            expect(mockAlert).toHaveBeenCalledWith('towingDashboard.requests.blockedTitle', expect.stringContaining('towingDashboard.tips.base.title'), expect.anything(), expect.anything());
        });

        it('takes a request they already quoted out of the new ones, and counts it as a quote sent', () => {
            mockFeed = { items: [request('a'), request('b', { myQuote: { price: '85', status: 'submitted', eta: '20 min' } })], loading: false, failed: false, reload: mockReload };
            const tree = render(<LocksmithDashboardView />);
            expect(tree.getByTestId('locksmith-request-open-a')).toBeTruthy();
            // It is no longer a new request: it has no "View request" of its own, only its quote card.
            expect(tree.queryByTestId('locksmith-request-open-b')).toBeNull();
            expect(tree.getByTestId('locksmith-quote-b')).toBeTruthy();
            expect(tree.getByText('locksmithDashboard.summaryQuotes')).toBeTruthy();
            expect(tree.getByText('locksmithDashboard.summaryRequests')).toBeTruthy();
        });

        it('shows the quotes sent in a section of their own, with the amount, and opens one as a locksmith request', () => {
            mockFeed = { items: [request('b', { myQuote: { price: '85', status: 'submitted', eta: '20 min', createdAt: '2026-12-16T10:00:00Z' } })], loading: false, failed: false, reload: mockReload };
            const tree = render(<LocksmithDashboardView />);
            expect(tree.getByTestId('locksmith-dashboard-quotes')).toBeTruthy();
            expect(tree.getByText('assist.yourQuotes')).toBeTruthy();
            expect(tree.getByText('$85.00')).toBeTruthy();
            fireEvent.press(tree.getByTestId('locksmith-quote-open-b'));
            expect(mockPush).toHaveBeenCalledWith({ pathname: '/assist/b', params: { requestId: 'b', assistanceType: 'locksmith' } });
        });

        it('has no section of quotes while none was sent', () => {
            mockFeed = { items: [request('a')], loading: false, failed: false, reload: mockReload };
            const tree = render(<LocksmithDashboardView />);
            expect(tree.queryByTestId('locksmith-dashboard-quotes')).toBeNull();
        });

        it('hides a request from its card', () => {
            mockFeed = { items: [request('r1')], loading: false, failed: false, reload: mockReload };
            const tree = render(<LocksmithDashboardView />);
            fireEvent.press(tree.getByTestId('locksmith-request-skip-r1'));
            expect(mockDismiss).toHaveBeenCalledWith('r1');
        });

        it('lets the provider retry a failed load', () => {
            mockFeed = { items: [], loading: false, failed: true, reload: mockReload };
            const tree = render(<LocksmithDashboardView />);
            fireEvent.press(tree.getByTestId('locksmith-dashboard-load-failed'));
            expect(mockReload).toHaveBeenCalled();
        });

        it('counts the open requests and the jobs under way in the summary', () => {
            mockFeed = { items: [request('a'), request('b')], loading: false, failed: false, reload: mockReload };
            mockAppointments = [{ id: 'j1', status: 'accepted' }];
            const tree = render(<LocksmithDashboardView />);
            expect(tree.getByText('locksmithDashboard.summaryRequests')).toBeTruthy();
            expect(tree.getByText('locksmithDashboard.summaryJobs')).toBeTruthy();
        });
    });

    describe('what needs attention', () => {
        it('shows no tips when the account is in order', () => {
            mockSnapshot = READY;
            const tree = render(<LocksmithDashboardView />);
            expect(tree.queryByTestId('locksmith-dashboard-tips')).toBeNull();
        });

        it('lists what is left and sends each tip to the locksmith\'s own screen', () => {
            mockSnapshot = { ...READY, branchCount: 0, insurancePolicies: [{ ...READY.insurancePolicies[0], insuranceVerified: false }] };
            const tree = render(<LocksmithDashboardView />);
            expect(tree.getByText('towingDashboard.tips.base.title')).toBeTruthy();
            expect(tree.getByText('towingDashboard.tips.insuranceWait.title')).toBeTruthy();
            // The first card is the base (the order of the tips); its pill is the tap target of the card.
            fireEvent.press(tree.getAllByTestId('attention-cta')[0]);
            expect(mockPush).toHaveBeenCalledWith({ pathname: '/locksmith-onboarding/base' });
        });
    });

    describe('the jobs and the money', () => {
        it('shows the jobs under way, the day at a glance and the last jobs', () => {
            mockAppointments = [{ id: 'a1', status: 'accepted' }, { id: 'a2', status: 'completed', car: 'Kia', completedAt: '2026-12-01T10:00:00Z' }];
            const tree = render(<LocksmithDashboardView />);
            expect(tree.getByText('active-a1')).toBeTruthy();
            expect(tree.getByTestId('locksmith-dashboard-today')).toBeTruthy();
            expect(tree.getByTestId('locksmith-dashboard-recent')).toBeTruthy();
            expect(tree.getByText('locksmithDashboard.stats.done')).toBeTruthy();
        });

        it('has no section of jobs under way or of recent ones with none', () => {
            const tree = render(<LocksmithDashboardView />);
            expect(tree.queryByTestId('locksmith-dashboard-underway')).toBeNull();
            expect(tree.queryByTestId('locksmith-dashboard-recent')).toBeNull();
        });

        it('shows the week only once something was earned in it', () => {
            mockKpis = { earnedToday: 0, week: { days: [0, 0, 0, 0, 0, 0, 0], todayIdx: 1, total: 0 } };
            expect(render(<LocksmithDashboardView />).queryByTestId('locksmith-dashboard-week')).toBeNull();
            mockKpis = { earnedToday: 120, week: { days: [0, 120, 0, 0, 0, 0, 0], todayIdx: 1, total: 120 } };
            const tree = render(<LocksmithDashboardView />);
            expect(tree.getByTestId('locksmith-dashboard-week')).toBeTruthy();
            // The same figure heads the Today block and the week's total.
            expect(tree.getAllByText('$120.00')).toHaveLength(2);
        });
    });

    describe('coverage and tips', () => {
        it('shows the base the provider works from, and sends them to edit it as a locksmith', () => {
            mockSnapshot = { ...READY, branches: [{ id: 'b1', name: 'Doral Base', address: '1 Main St, Doral, FL', phone: null }] };
            const tree = render(<LocksmithDashboardView />);
            expect(tree.getByText('Doral Base')).toBeTruthy();
            expect(tree.getByText('1 Main St, Doral, FL')).toBeTruthy();
            fireEvent.press(tree.getByTestId('locksmith-dashboard-coverage-edit'));
            expect(mockPush).toHaveBeenCalledWith('/locksmith-onboarding/base?manage=1');
        });

        it('asks for a base when there is none', () => {
            mockSnapshot = { ...READY, branchCount: 0, branches: [] };
            const tree = render(<LocksmithDashboardView />);
            expect(tree.getByText('locksmithDashboard.coverage.noBase')).toBeTruthy();
            expect(tree.getByText('locksmithDashboard.coverage.add')).toBeTruthy();
        });

        it('lists the tips for more jobs, the locksmith\'s own', () => {
            const tree = render(<LocksmithDashboardView />);
            expect(tree.getByText('locksmithDashboard.coach.available.title')).toBeTruthy();
            expect(tree.getByTestId('locksmith-coach-proof')).toBeTruthy();
            expect(tree.getByText('locksmithDashboard.coach.read.body')).toBeTruthy();
            expect(tree.queryByTestId('towing-coach-photos')).toBeNull();
        });

        it('folds a section with its title and opens it with the next tap, kept apart from the tow provider\'s', async () => {
            const tree = render(<LocksmithDashboardView />);
            expect(tree.getByText('locksmithDashboard.coach.available.title')).toBeTruthy();
            fireEvent.press(tree.getByText('locksmithDashboard.coach.title'));
            expect(tree.queryByText('locksmithDashboard.coach.available.title')).toBeNull();
            // The choice is written for the account, under its own key.
            await waitFor(() => expect(Object.keys(mockStore).some((k) => k.endsWith('me.locksmith'))).toBe(true));
            fireEvent.press(tree.getByText('locksmithDashboard.coach.title'));
            expect(tree.getByText('locksmithDashboard.coach.available.title')).toBeTruthy();
        });
    });
});
