import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import React from 'react';

import JobDetailScreen from '@/app/(tabs)/job-detail';

// These tests exercise the screens with the sample openings: the board itself is live (JOBS_LIVE), so the sample mode is pinned here.
jest.mock('@/lib/jobs', () => ({ ...jest.requireActual('@/lib/jobs'), JOBS_LIVE: false, JOBS_ENABLED: true }));
jest.mock('expo-router', () => ({
    useLocalSearchParams: () => ({ id: 'sample-1' }),
    useFocusEffect: jest.fn(),
    useRouter: () => ({ push: jest.fn(), back: jest.fn() }),
}));
jest.mock('@/context/UserContext', () => ({
    useUser: () => ({ user: { id: 'm1', role: 'mechanic', name: 'Leo', surname: 'Diaz', phone: '+13055550101', email: 'leo@example.com' } }),
}));
jest.mock('react-i18next', () => ({
    useTranslation: () => ({ t: (key: string, o?: Record<string, unknown>) => (o?.note ? `${key}:${o.note}` : key), i18n: { language: 'en' } }),
}));
jest.mock('@/lib/dao/AppointmentDAO', () => ({
    appointmentDAO: { getMyStats: () => Promise.resolve({ avgRating: 4.9, ratingCount: 12, completedCount: 30 }) },
}));
jest.mock('@/components/ui/FixedLocationMap', () => ({
    FixedLocationMap: (props: { approximate: boolean }) => { const { View } = require('react-native'); return <View testID="approx-map" accessibilityLabel={String(props.approximate)} />; },
}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

describe('Job detail', () => {
    it('shows the data that will be shared before sending, and marks the opening as applied after', async () => {
        const view = render(<JobDetailScreen />);
        await waitFor(() => expect(view.getByTestId('job-when')).toBeTruthy());

        // The business keeps its name back until the technician applies; the map shows only the area; ASE wears its mark.
        expect(view.queryByText('Coral Springs Toyota')).toBeNull();
        expect(view.getByTestId('job-hidden-note')).toBeTruthy();
        expect(view.getByTestId('approx-map').props.accessibilityLabel).toBe('true');
        expect(view.getByTestId('job-certs')).toBeTruthy();
        expect(view.getByText('ASE A5 — Brakes')).toBeTruthy();
        // What the business form asks for: how many, the experience, anything else, and the last day to apply.
        expect(view.getByTestId('job-asks')).toBeTruthy();
        expect(view.getByTestId('job-also')).toBeTruthy();
        expect(view.getByTestId('job-apply-by')).toBeTruthy();
        expect(view.getByTestId('job-type-eyebrow')).toBeTruthy();

        // The pay and the day are said before anything else.
        expect(view.getByText('JOBS.DETAIL.PAIDBYHOUR')).toBeTruthy();
        expect(view.getByTestId('job-when')).toBeTruthy();
        fireEvent.changeText(view.getByTestId('job-apply-message'), 'I can start Saturday');

        await act(async () => { fireEvent.press(view.getByTestId('job-apply')); });
        expect(view.getByText('Leo Diaz')).toBeTruthy();
        expect(view.getByText('leo@example.com')).toBeTruthy();
        // The platform's reviews go with the application, and the sheet says so, with the numbers.
        expect(view.getByText('jobs.apply.sharedReviews')).toBeTruthy();
        expect(view.queryByTestId('job-apply-reviews-sub')).toBeNull();
        expect(view.getByTestId('job-apply-profile')).toBeTruthy();
        expect(view.getByText('jobs.apply.yourNote:I can start Saturday')).toBeTruthy();

        await act(async () => { fireEvent.press(view.getByTestId('job-apply-send')); });
        await waitFor(() => expect(view.getByTestId('job-applied')).toBeTruthy());
        // Applied: what happens next, without naming the business; the name shows in the title.
        expect(view.getByTestId('job-sent')).toBeTruthy();
        await waitFor(() => expect(view.getByText('Coral Springs Toyota')).toBeTruthy());
        expect(view.queryByTestId('job-hidden-note')).toBeNull();
        expect(view.queryByTestId('job-apply')).toBeNull();
    });
});
