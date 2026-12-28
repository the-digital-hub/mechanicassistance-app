import { detailsLocked, detailsOpenAt } from '../reveal';

const job = (date: string, extra = {}) => ({ type: 'scheduled', status: 'accepted', date, ...extra });

describe('details of a scheduled job open shortly before it', () => {
    const start = '2026-12-07T15:00:00Z';
    it('opens 2 hours before the arrival', () => {
        expect(detailsOpenAt(job(start))?.toISOString()).toBe('2026-12-07T13:00:00.000Z');
    });
    it('is locked days before, open from 2 hours before', () => {
        expect(detailsLocked(job(start), Date.parse('2026-12-02T12:00:00Z'))).toBe(true);
        expect(detailsLocked(job(start), Date.parse('2026-12-07T12:59:00Z'))).toBe(true);
        expect(detailsLocked(job(start), Date.parse('2026-12-07T13:00:00Z'))).toBe(false);
    });
    it('never locks other kinds, started jobs or jobs with no time', () => {
        expect(detailsLocked({ type: 'immediate', status: 'accepted', date: start }, 0)).toBe(false);
        expect(detailsLocked(job(start, { status: 'in_progress' }), 0)).toBe(false);
        expect(detailsLocked({ type: 'scheduled', status: 'accepted' }, 0)).toBe(false);
    });
});
