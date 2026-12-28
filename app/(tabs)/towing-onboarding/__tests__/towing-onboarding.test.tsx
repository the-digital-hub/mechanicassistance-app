import React from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react-native';

import TowingOnboardingScreen from '../index';
import { type OnboardingSnapshot, summarize as mockSummarize } from '@/lib/towing/onboardingEngine';

const mockPush = jest.fn();
const mockComplete = jest.fn();
const mockReload = jest.fn();
let mockHook: { snapshot: OnboardingSnapshot | null; failed: string[]; loading: boolean };

const mockReplace = jest.fn();
const mockUpdateUser = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: (...a: unknown[]) => mockPush(...a), replace: (...a: unknown[]) => mockReplace(...a), back: jest.fn() }) }));
jest.mock('@/context/UserContext', () => ({ useUser: () => ({ updateUser: (...a: unknown[]) => mockUpdateUser(...a) }) }));
jest.mock('expo-web-browser', () => ({ openBrowserAsync: jest.fn() }));
jest.mock('react-i18next', () => ({
    useTranslation: () => ({ t: (key: string, vars?: Record<string, unknown>) => (vars ? `${key}:${JSON.stringify(vars)}` : key), i18n: { language: 'en' } }),
}));
jest.mock('@/lib/towing/useTowingOnboarding', () => ({
    // `mock`-prefixed on purpose: jest lets a mock factory read those lazily.
    useTowingOnboarding: () => ({ ...mockHook, summary: mockSummarize(mockHook.snapshot), reload: mockReload }),
}));
jest.mock('@/lib/dao/TowingProviderDAO', () => ({ towingProviderDAO: { completeOnboarding: (...a: unknown[]) => mockComplete(...a) } }));
jest.mock('@/lib/dao/ConnectDAO', () => ({ connectDAO: { onboardingLink: jest.fn() } }));
jest.mock('@/lib/ui/appAlert', () => ({ appAlert: jest.fn() }));

const FUTURE = new Date(Date.now() + 200 * 86400000).toISOString();
const READY: OnboardingSnapshot = {
    userId: 'u1',
    kyc: { status: 'Approved', identityVerified: true },
    organization: { id: 't1', name: 'Tow Co', type: 'towing', membershipRole: 'org_admin', onboardingCompletedAt: null },
    branchCount: 1,
    membersCount: 0,
    insurancePolicies: [{ id: 'i1', carrierName: 'Acme', policyNumber: 'P-1', expirationDate: FUTURE, insuranceVerified: false }],
    registeredDocuments: [],
    legalPolicies: { available: true, itemCount: 1, hasPending: false },
    connect: null,
};

beforeEach(() => {
    jest.clearAllMocks();
    mockComplete.mockResolvedValue({});
    mockReload.mockResolvedValue(undefined);
    mockHook = { snapshot: READY, failed: [], loading: false };
});

describe('TowingOnboardingScreen (compliance centre)', () => {
    it('shows the stage the server state gives, not a stored one', () => {
        const { getByText } = render(<TowingOnboardingScreen />);
        // identity, business, base and insurance entered but the enrollment not sent
        getByText('towingOnboarding.stage.onboarding_incomplete');
    });

    it('lists the steps with their state and sends the provider to the right screen', () => {
        const { getByTestId, getByText } = render(<TowingOnboardingScreen />);
        fireEvent.press(getByTestId('towing-onboarding-step-insurance'));
        expect(mockPush).toHaveBeenCalledWith('/towing-onboarding/insurance');
        fireEvent.press(getByTestId('towing-onboarding-step-identity'));
        expect(mockPush).toHaveBeenCalledWith({ pathname: '/verify-identity', params: { from: 'towing' } }); // opened as the first step
        getByText('towingOnboarding.state.pending'); // the insurance is waiting for review
    });

    it('offers to send the enrollment only when it can be sent, and sends it through the business', async () => {
        const { getByText } = render(<TowingOnboardingScreen />);
        fireEvent.press(getByText('towingOnboarding.submit'));
        await waitFor(() => expect(mockComplete).toHaveBeenCalledWith('t1'));
        expect(mockReload).toHaveBeenCalled();
    });

    it('does not let it be sent without a business base', () => {
        mockHook = { ...mockHook, snapshot: { ...READY, branchCount: 0 } };
        const { getByText } = render(<TowingOnboardingScreen />);
        fireEvent.press(getByText('towingOnboarding.submit'));
        expect(mockComplete).not.toHaveBeenCalled();
    });

    it('hides the send button once the enrollment is sent', () => {
        mockHook = { ...mockHook, snapshot: { ...READY, organization: { ...READY.organization!, onboardingCompletedAt: '2026-12-15T10:00:00Z' } } };
        const { queryByText, getByText } = render(<TowingOnboardingScreen />);
        expect(queryByText('towingOnboarding.submit')).toBeNull();
        getByText('towingOnboarding.stage.submitted_for_review');
    });

    it('says when a part could not be read, instead of showing it as undone silently', () => {
        mockHook = { ...mockHook, failed: ['insurance'] };
        const { getByTestId } = render(<TowingOnboardingScreen />);
        fireEvent.press(getByTestId('towing-onboarding-load-failed'));
        expect(mockReload).toHaveBeenCalled();
    });

    it('never shows the payout step while its flag is off', () => {
        const { queryByTestId } = render(<TowingOnboardingScreen />);
        expect(queryByTestId('towing-onboarding-step-payout')).toBeNull();
    });
});
