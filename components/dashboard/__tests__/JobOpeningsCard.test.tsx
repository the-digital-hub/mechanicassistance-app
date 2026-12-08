import { fireEvent, render } from '@testing-library/react-native';
import React from 'react';

import type { JobOpening } from '@/lib/jobs';
import { JobOpeningsCard } from '../JobOpeningsCard';

const job = (id: string, over: Partial<JobOpening> = {}): JobOpening => ({
    id, employerName: `Shop ${id}`, employerType: 'repair_shop', title: 'Tech', description: '', city: 'Weston', state: 'FL', distanceMiles: 2,
    payAmount: 30, payUnit: 'hour', schedule: 'Sat', publishedAt: '2026-12-01T00:00:00Z', expiresAt: '2026-12-30T00:00:00Z', ...over,
});

jest.mock('react-i18next', () => ({
    useTranslation: () => ({ t: (key: string, o?: Record<string, unknown>) => (o?.city !== undefined ? `${key}|${o.city}` : key), i18n: { language: 'en' } }),
}));

describe('JobOpeningsCard', () => {
    it('draws nothing without openings, or when all were applied to', () => {
        expect(render(<JobOpeningsCard items={[]} onOpen={jest.fn()} onSeeAll={jest.fn()} />).queryByTestId('dashboard-jobs')).toBeNull();
        expect(render(<JobOpeningsCard items={[job('1', { applied: true })]} onOpen={jest.fn()} onSeeAll={jest.fn()} />).queryByTestId('dashboard-jobs')).toBeNull();
    });
    it('does not give away a name that is kept back', () => {
        const view = render(<JobOpeningsCard items={[job('1', { employerName: null, employerType: 'dealership' })]} onOpen={jest.fn()} onSeeAll={jest.fn()} />);
        expect(view.getByText('jobs.anonymous.dealership|Weston')).toBeTruthy();
    });
    it('lists at most three, skips the applied ones, and opens the tapped one or the board', () => {
        const onOpen = jest.fn();
        const onSeeAll = jest.fn();
        const view = render(<JobOpeningsCard items={[job('1', { applied: true }), job('2'), job('3'), job('4'), job('5')]} onOpen={onOpen} onSeeAll={onSeeAll} />);
        expect(view.queryByTestId('dashboard-job-1')).toBeNull();
        expect(view.queryByTestId('dashboard-job-5')).toBeNull();
        fireEvent.press(view.getByTestId('dashboard-job-3'));
        expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ id: '3' }));
        fireEvent.press(view.getByTestId('dashboard-jobs-all'));
        expect(onSeeAll).toHaveBeenCalled();
    });
});
