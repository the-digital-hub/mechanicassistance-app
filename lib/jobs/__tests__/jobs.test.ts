import { countNew } from '../hooks';
import { NO_JOB_FILTERS, daysLeft, employerLabel, countJobFilters, daysText, filterOpenings, hoursText, payText, placeText, relativeDay, shiftHours, sortByDistance, timeText, whenText, type JobOpening } from '../index';

const t = (key: string, o?: Record<string, unknown>) => `${key}|${o?.amount ?? ''}`;

describe('job board text', () => {
    it('writes the pay by the hour or by the day, without cents when there are none', () => {
        expect(payText({ payAmount: 35, payUnit: 'hour' }, t)).toBe('jobs.pay.hour|$35');
        expect(payText({ payAmount: 280.5, payUnit: 'day' }, t)).toBe('jobs.pay.day|$280.50');
    });
    it('writes the place and the distance, skipping what is missing', () => {
        expect(placeText({ city: 'Weston', state: 'FL', distanceMiles: 3.24 })).toBe('Weston, FL · 3.2 mi');
        expect(placeText({ city: 'Weston', state: '', distanceMiles: null })).toBe('Weston');
        expect(placeText({ city: '', state: '', distanceMiles: undefined })).toBe('');
    });
    it('puts the nearest first and the ones without a distance last', () => {
        const list = [{ id: 'a', distanceMiles: null }, { id: 'b', distanceMiles: 9 }, { id: 'c', distanceMiles: 2 }];
        expect(sortByDistance(list).map((o) => o.id)).toEqual(['c', 'b', 'a']);
    });
});

describe('countNew', () => {
    it('counts the openings neither seen nor applied to', () => {
        const items = [{ id: '1' }, { id: '2' }, { id: '3', applied: true }, { id: '4' }];
        expect(countNew(items, ['2'])).toBe(2);
        expect(countNew([], [])).toBe(0);
    });
});

describe('when', () => {
    it('writes the time the way each language reads it', () => {
        expect(timeText('08:00', 'en-US')).toBe('8am');
        expect(timeText('16:30', 'en')).toBe('4:30pm');
        expect(timeText('00:00', 'en')).toBe('12am');
        expect(timeText('16:30', 'es')).toBe('16:30');
        expect(timeText(null, 'en')).toBe('');
        expect(hoursText({ startTime: '08:00', endTime: '17:00' }, 'en')).toBe('8am–5pm');
        expect(hoursText({ startTime: '08:00', endTime: null }, 'en')).toBe('');
    });
    it('measures the shift, overnight included', () => {
        expect(shiftHours({ startTime: '08:00', endTime: '17:00' })).toBe(9);
        expect(shiftHours({ startTime: '07:30', endTime: '12:00' })).toBe(4.5);
        expect(shiftHours({ startTime: '22:00', endTime: '06:00' })).toBe(8);
        expect(shiftHours({ startTime: null, endTime: '06:00' })).toBeNull();
    });
    it('groups days in a row into a range', () => {
        expect(daysText(['sat', 'sun'], 'en', 'Every day')).toBe('Sat, Sun');
        expect(daysText(['mon', 'tue', 'wed', 'thu', 'fri'], 'en', 'Every day')).toBe('Mon–Fri');
        expect(daysText(['fri', 'mon', 'wed'], 'en', 'Every day')).toBe('Mon, Wed, Fri');
        expect(daysText(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'], 'en', 'Every day')).toBe('Every day');
        expect(daysText([], 'en', 'Every day')).toBe('');
    });
    it('says today and tomorrow for the start date', () => {
        const now = new Date(2026, 11, 8, 15, 0);
        expect(relativeDay('2026-12-08', now)).toBe('today');
        expect(relativeDay('2026-12-09', now)).toBe('tomorrow');
        expect(relativeDay('2026-12-10', now)).toBeNull();
        expect(relativeDay(null, now)).toBeNull();
    });
    it('counts the days left to apply', () => {
        const now = new Date(2026, 11, 8, 15, 0);
        expect(daysLeft('2026-12-08', now)).toBe(0);
        expect(daysLeft('2026-12-11', now)).toBe(3);
        expect(daysLeft('2026-12-07', now)).toBe(-1);
        expect(daysLeft(null, now)).toBeNull();
    });
    it('keeps the shop\'s daily schedule text next to the dates when it gave no times (the business form)', () => {
        const o = { schedule: '08:00 AM – 05:00 PM (Mon–Fri)', startsOn: '2026-12-14', endsOn: '2026-12-20' } as JobOpening;
        expect(whenText(o, 'en', 'Every day')).toBe('Dec 14 – Dec 20 · 08:00 AM – 05:00 PM (Mon–Fri)');
    });
    it('sums up the when for the list, and falls back to the shop\'s own words', () => {
        const base = { schedule: 'Weekends, early' } as JobOpening;
        expect(whenText({ ...base, startsOn: '2026-12-11', startTime: '08:00', endTime: '17:00' }, 'en', 'Every day')).toBe('Fri, Dec 11 · 8am–5pm');
        expect(whenText({ ...base, days: ['mon', 'tue', 'wed'], startTime: '06:00', endTime: '14:00' }, 'en', 'Every day')).toBe('Mon–Wed · 6am–2pm');
        expect(whenText(base, 'en', 'Every day')).toBe('Weekends, early');
    });
});

describe('filterOpenings', () => {
    const o = (id: string, over: Partial<JobOpening>): JobOpening => ({
        id, employerName: 'Shop', employerType: 'repair_shop', title: 'Tech', description: '', city: 'Weston', state: 'FL', distanceMiles: 5,
        payAmount: 30, payUnit: 'hour', schedule: '', publishedAt: '', expiresAt: '', ...over,
    });
    const list = [
        o('a', { employerName: 'Coral Springs Toyota', employerType: 'dealership', city: 'Coral Springs', distanceMiles: 6 }),
        o('b', { employerName: 'Pembroke Auto Repair', payUnit: 'day', city: 'Pembroke Pines', distanceMiles: 1.8, specialty: 'Engine diagnostics' }),
        o('c', { employerName: 'Fleet Care', employerType: 'other', distanceMiles: null }),
    ];
    it('searches name, role, city and specialty, every word', () => {
        expect(filterOpenings(list, 'toyota', NO_JOB_FILTERS).map((x) => x.id)).toEqual(['a']);
        expect(filterOpenings(list, 'pines diag', NO_JOB_FILTERS).map((x) => x.id)).toEqual(['b']);
        expect(filterOpenings(list, '  ', NO_JOB_FILTERS)).toHaveLength(3);
    });
    it('filters by business, how it is paid and distance (no distance is not cut)', () => {
        expect(filterOpenings(list, '', { ...NO_JOB_FILTERS, type: 'dealership' }).map((x) => x.id)).toEqual(['a']);
        expect(filterOpenings(list, '', { ...NO_JOB_FILTERS, unit: 'day' }).map((x) => x.id)).toEqual(['b']);
        expect(filterOpenings(list, '', { ...NO_JOB_FILTERS, maxMiles: 5 }).map((x) => x.id)).toEqual(['b', 'c']);
    });
    it('counts the filters that are on', () => {
        expect(countJobFilters(NO_JOB_FILTERS)).toBe(0);
        expect(countJobFilters({ type: 'other', unit: null, maxMiles: 10 })).toBe(2);
    });
});

describe('employerLabel', () => {
    const tt = (key: string, o?: Record<string, unknown>) => `${key}|${o?.city ?? ''}`;
    it('gives the name once it is known, and the kind of business and the city while it is kept back', () => {
        expect(employerLabel({ employerName: 'Coral Springs Toyota', employerType: 'dealership', city: 'Coral Springs' }, tt)).toBe('Coral Springs Toyota');
        expect(employerLabel({ employerName: null, employerType: 'dealership', city: 'Coral Springs' }, tt)).toBe('jobs.anonymous.dealership|Coral Springs');
        expect(employerLabel({ employerType: 'other', city: '' }, (k) => 'A business in ')).toBe('A business');
    });
});
