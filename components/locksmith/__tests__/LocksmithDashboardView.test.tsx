import { fireEvent, render } from '@testing-library/react-native';
import React from 'react';

import { type OnboardingSnapshot, summarize } from '@/lib/towing/onboardingEngine';
import { LocksmithDashboardView } from '../LocksmithDashboardView';
import { LocksmithRequestsView } from '../LocksmithRequestsView';

const mockPush = jest.fn();
let mockSnapshot: OnboardingSnapshot | null = null;

jest.mock('expo-router', () => ({ useRouter: () => ({ back: jest.fn(), push: mockPush, replace: jest.fn() }), useFocusEffect: jest.fn() }));
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'en' } }) }));
jest.mock('@/components/ui/RoundedTabBar', () => ({ useTabBarInset: () => 0 }));
jest.mock('@expo/vector-icons', () => ({ Ionicons: 'Ionicons' }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('expo-linear-gradient', () => ({ LinearGradient: 'LinearGradient' }));
jest.mock('@/context/UserContext', () => ({ useUser: () => ({ user: { id: 'me', name: 'Diego Mazza' } }) }));
jest.mock('@/lib/dao/TowingProviderDAO', () => ({ towingProviderDAO: {}, locksmithProviderDAO: {} }));
const mockSummarize = (snapshot: OnboardingSnapshot) => summarize(snapshot);
jest.mock('@/lib/towing/useTowingOnboarding', () => ({
    useTowingOnboarding: () => ({ snapshot: mockSnapshot, summary: mockSnapshot ? mockSummarize(mockSnapshot) : { stage: 'not_started', complianceStatus: 'not_started' } }),
}));

const SNAPSHOT: OnboardingSnapshot = {
    userId: 'me',
    kyc: { status: 'Approved', identityVerified: true },
    organization: { id: 'l1', name: 'Key Co', type: 'locksmith', membershipRole: 'org_admin' },
    branchCount: 0,
    membersCount: 0,
    insurancePolicies: [],
    registeredDocuments: [],
    legalPolicies: { available: true, itemCount: 1, hasPending: false },
    connect: null,
};

beforeEach(() => {
    jest.clearAllMocks();
    mockSnapshot = null;
});

describe('the locksmith provider dashboard', () => {
    it('greets the provider by first name, with no company line while nothing is known about the business', () => {
        const tree = render(<LocksmithDashboardView />);
        expect(tree.getByText('locksmithDashboard.ready, Diego')).toBeTruthy();
        expect(tree.queryByTestId('locksmith-dashboard-company')).toBeNull();
    });

    it('names the company next to the person, and says what is left of the setup', () => {
        mockSnapshot = SNAPSHOT;
        const tree = render(<LocksmithDashboardView />);
        expect(tree.getByText('Key Co')).toBeTruthy();
        expect(tree.getByTestId('locksmith-dashboard-progress')).toBeTruthy();
    });

    it('takes the provider to its own setup, the locksmith one', () => {
        mockSnapshot = SNAPSHOT;
        const tree = render(<LocksmithDashboardView />);
        fireEvent.press(tree.getByTestId('locksmith-dashboard-progress-cta'));
        expect(mockPush).toHaveBeenCalledWith('/locksmith-onboarding');
    });

    it('says the requests are coming, not an empty list that looks broken', () => {
        const tree = render(<LocksmithDashboardView />);
        expect(tree.getByText('locksmithDashboard.requests.empty')).toBeTruthy();
    });
});

describe('the locksmith provider Requests tab', () => {
    it('has its own heading and the same coming-soon card', () => {
        const tree = render(<LocksmithRequestsView />);
        expect(tree.getByText('locksmithDashboard.tab.title')).toBeTruthy();
        expect(tree.getByTestId('locksmith-requests-empty')).toBeTruthy();
    });
});
