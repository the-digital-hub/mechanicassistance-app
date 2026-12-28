import { act, fireEvent, render, waitFor, within } from '@testing-library/react-native';
import React from 'react';

import AsyncStorage from '@react-native-async-storage/async-storage';

import JobsScreen from '@/app/(tabs)/jobs';
import { jobOpeningDAO } from '@/lib/dao/JobOpeningDAO';

const mockPush = jest.fn();
// These tests exercise the screens with the sample openings: the board itself is live (JOBS_LIVE), so the sample mode is pinned here.
jest.mock('@/lib/jobs', () => ({ ...jest.requireActual('@/lib/jobs'), JOBS_LIVE: false, JOBS_ENABLED: true }));
jest.mock('expo-router', () => ({
    useFocusEffect: (cb: () => void | (() => void)) => { const React = require('react'); React.useEffect(cb, [cb]); },
    useRouter: () => ({ push: mockPush }),
}));
jest.mock('react-i18next', () => ({
    useTranslation: () => ({ t: (key: string, o?: Record<string, unknown>) => (o?.count !== undefined ? `${key}:${o.count}` : key), i18n: { language: 'en' } }),
}));
jest.mock('@/components/ui/RoundedTabBar', () => ({ useTabBarInset: () => 0 }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

describe('Job board list', () => {
    beforeEach(async () => { await AsyncStorage.removeItem('jobs:dismissedIds'); });

    it('lists the openings, searches them, and opens one', async () => {
        const view = render(<JobsScreen />);
        await waitFor(() => expect(view.getByTestId('job-card-sample-1')).toBeTruthy());
        expect(view.getByTestId('jobs-count').props.children).toBe('jobs.results:3');
        // Each card says how it is paid; "Applied" shows only on the ones applied to.
        expect(view.getAllByTestId('job-card-unit')).toHaveLength(3);
        expect(view.queryByTestId('job-card-applied')).toBeNull();

        await act(async () => { fireEvent.changeText(view.getByTestId('jobs-search'), 'pembroke'); });
        expect(view.queryByTestId('job-card-sample-1')).toBeNull();
        expect(view.getByTestId('job-card-sample-2')).toBeTruthy();

        await act(async () => { fireEvent.changeText(view.getByTestId('jobs-search'), 'zzz'); });
        expect(view.getByTestId('jobs-none')).toBeTruthy();

        await act(async () => { fireEvent.changeText(view.getByTestId('jobs-search'), ''); });
        fireEvent.press(view.getByTestId('job-card-sample-1'));
        expect(mockPush).toHaveBeenCalledWith({ pathname: '/job-detail', params: { id: 'sample-1' } });
    });

    it('crosses an opening out of the list, keeps it under "Dismissed" and brings it back', async () => {
        const view = render(<JobsScreen />);
        await waitFor(() => expect(view.getByTestId('job-card-sample-1')).toBeTruthy());
        await act(async () => { fireEvent.press(within(view.getByTestId('job-card-sample-1')).getByTestId('job-card-dismiss')); });
        expect(view.queryByTestId('job-card-sample-1')).toBeNull();
        expect(view.getByTestId('jobs-count').props.children).toBe('jobs.results:2');
        expect(JSON.parse((await AsyncStorage.getItem('jobs:dismissedIds')) ?? '[]')).toEqual(['sample-1']);

        // The "Dismissed" filter shows only that one, with "restore" instead of the cross.
        await act(async () => { fireEvent.press(view.getByTestId('jobs-filters')); });
        await act(async () => { fireEvent.press(view.getByTestId('jobs-f-dismissed-yes')); });
        await act(async () => { fireEvent.press(view.getByTestId('jobs-filters-apply')); });
        await waitFor(() => expect(view.getByTestId('job-card-sample-1')).toBeTruthy());
        expect(view.queryByTestId('job-card-sample-2')).toBeNull();
        await act(async () => { fireEvent.press(view.getByTestId('job-card-restore')); });
        expect(JSON.parse((await AsyncStorage.getItem('jobs:dismissedIds')) ?? '[]')).toEqual([]);
    });

    it('filters by how it is paid from the sheet, and shows the count on the button', async () => {
        const view = render(<JobsScreen />);
        await waitFor(() => expect(view.getByTestId('jobs-filters')).toBeTruthy());
        await act(async () => { fireEvent.press(view.getByTestId('jobs-filters')); });
        await act(async () => { fireEvent.press(view.getByTestId('jobs-f-unit-day')); });
        await act(async () => { fireEvent.press(view.getByTestId('jobs-filters-apply')); });
        expect(view.queryByTestId('job-card-sample-1')).toBeNull();
        expect(view.getByTestId('job-card-sample-2')).toBeTruthy();
        expect(view.getByText('1')).toBeTruthy();
    });
});

describe('Job board alerts prompt', () => {
    beforeEach(async () => { await AsyncStorage.clear(); });
    it('turns the alerts on, says so, and then goes away', async () => {
        const view = render(<JobsScreen />);
        await waitFor(() => expect(view.getByTestId('jobs-alerts-prompt')).toBeTruthy());
        await act(async () => { fireEvent.press(view.getByTestId('jobs-alerts-on')); });
        expect(view.queryByTestId('jobs-alerts-prompt')).toBeNull();
        expect(view.getByTestId('jobs-alerts-done')).toBeTruthy();
        expect(await jobOpeningDAO.getAlerts()).toBe(true);
    });
    it('the cross dismisses it without turning the alerts on', async () => {
        await jobOpeningDAO.setAlerts(false);
        const view = render(<JobsScreen />);
        await waitFor(() => expect(view.getByTestId('jobs-alerts-prompt')).toBeTruthy());
        await act(async () => { fireEvent.press(view.getByTestId('jobs-alerts-later')); });
        expect(view.queryByTestId('jobs-alerts-prompt')).toBeNull();
        expect(view.queryByTestId('jobs-alerts-done')).toBeNull();
        expect(await jobOpeningDAO.getAlerts()).toBe(false);
    });
});
