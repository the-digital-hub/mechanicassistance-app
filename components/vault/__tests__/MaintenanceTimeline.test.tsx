import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';

import type { MaintenanceStep } from '@/lib/vault/maintenance';
import { MaintenanceTimeline } from '../MaintenanceTimeline';

jest.mock('lucide-react-native', () => ({ CalendarClock: 'CalendarClock' }));
jest.mock('react-i18next', () => ({
    useTranslation: () => ({
        i18n: { language: 'en' },
        t: (key: string, opts?: Record<string, unknown>) => (opts ? `${key} ${JSON.stringify(opts)}` : key),
    }),
}));

const step = (kind: MaintenanceStep['kind'], over: Partial<MaintenanceStep> = {}): MaintenanceStep => ({
    kind, state: 'later', dueMiles: 52500, milesLeft: 2500, dueAt: null, daysLeft: null, lastAt: '2026-10-01T00:00:00Z', lastMiles: 45000, everyMiles: 7500, estimated: false, ...over,
});

describe('MaintenanceTimeline', () => {
    it('shows where the vehicle is now and what comes next, with its state and how far', () => {
        const { getByText } = render(<MaintenanceTimeline steps={[step('oil', { state: 'overdue', milesLeft: -500, dueMiles: 45000 }), step('rotation')]} mileage={45500} onSchedule={() => undefined} />);
        expect(getByText('vault.maintenance.now')).toBeTruthy();
        expect(getByText('vault.maintenance.kind.oil')).toBeTruthy();
        expect(getByText('vault.maintenance.state.overdue')).toBeTruthy();
        expect(getByText('vault.maintenance.kind.rotation')).toBeTruthy();
    });

    it('opens the rest with "show more" and goes to schedule', () => {
        const kinds = ['oil', 'rotation', 'brakes', 'cabinFilter', 'airFilter', 'coolant'] as const;
        const onSchedule = jest.fn();
        const { queryByText, getByTestId } = render(<MaintenanceTimeline steps={kinds.map((k) => step(k))} mileage={45500} onSchedule={onSchedule} />);
        expect(queryByText('vault.maintenance.kind.coolant')).toBeNull();
        fireEvent.press(getByTestId('maintenance-toggle'));
        expect(queryByText('vault.maintenance.kind.coolant')).toBeTruthy();
        fireEvent.press(getByTestId('maintenance-schedule'));
        expect(onSchedule).toHaveBeenCalled();
    });

    it('does not break with no mileage or no record', () => {
        const { getByText } = render(<MaintenanceTimeline steps={[step('oil', { estimated: true, lastAt: null, lastMiles: null, milesLeft: null })]} mileage={null} onSchedule={() => undefined} />);
        expect(getByText('vault.maintenance.kind.oil')).toBeTruthy();
    });
});
