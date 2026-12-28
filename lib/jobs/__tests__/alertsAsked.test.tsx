import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, renderHook, waitFor } from '@testing-library/react-native';

import { jobOpeningDAO } from '../../dao/JobOpeningDAO';
import { alertsAsked, markAlertsAsked, useJobAlerts } from '../hooks';

// These tests exercise the screens with the sample openings: the board itself is live (JOBS_LIVE), so the sample mode is pinned here.
jest.mock('@/lib/jobs', () => ({ ...jest.requireActual('@/lib/jobs'), JOBS_LIVE: false, JOBS_ENABLED: true }));
jest.mock('expo-router', () => ({
    useFocusEffect: (cb: () => void | (() => void)) => { const React = require('react'); React.useEffect(cb, [cb]); },
}));

describe('job alerts question', () => {
    beforeEach(async () => { await AsyncStorage.clear(); await jobOpeningDAO.setAlerts(false); });

    it('is asked again once the alerts are turned off, and not when they are turned on', async () => {
        const { result } = renderHook(() => useJobAlerts(true));
        await waitFor(() => expect(result.current.on).toBe(false));

        markAlertsAsked();
        await act(async () => { await result.current.set(true); });
        await waitFor(() => expect(result.current.on).toBe(true));
        expect(await alertsAsked()).toBe(true);

        await act(async () => { await result.current.set(false); });
        await waitFor(() => expect(result.current.on).toBe(false));
        expect(await alertsAsked()).toBe(false);
    });
});
