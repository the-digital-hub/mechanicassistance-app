import { countNew } from '../hooks';
import { NO_JOB_FILTERS, applicationAnswered, applicationAccepted, applicationDeclined, specialtiesOf, daysLeft, employerLabel, countJobFilters, daysText, filterOpenings, hoursText, payText, placeText, relativeDay, shiftHours, sortByDistance, timeText, whenText, type JobOpening } from '../index';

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
        expect(countJobFilters({ ...NO_JOB_FILTERS, type: 'other', maxMiles: 10 })).toBe(2);
        expect(countJobFilters({ ...NO_JOB_FILTERS, specialty: 'Brakes', when: 'week', maxExperience: 0, certs: 'none' })).toBe(4);
    });
    it('filters by specialty, when it starts, the experience asked and the certifications', () => {
        const now = new Date(2026, 11, 10);
        const more = [
            o('s1', { specialty: 'Brakes', startsOn: '2026-12-10', experienceYears: null, certifications: null }),
            o('s2', { specialty: 'Engine', startsOn: '2026-12-15', experienceYears: 3, certifications: ['ASE A5'] }),
            o('s3', { specialty: 'Brakes', startsOn: '2027-01-20', experienceYears: 6, certifications: ['ASE Master'] }),
            o('s4', { specialty: 'Brakes', startsOn: '2026-12-01', endsOn: '2026-12-20' }),
            o('s5', { specialty: null, startsOn: null }),
        ];
        const ids = (f: Partial<typeof NO_JOB_FILTERS>) => filterOpenings(more, '', { ...NO_JOB_FILTERS, ...f }, now).map((x) => x.id);
        expect(ids({ specialty: 'Brakes' })).toEqual(['s1', 's3', 's4']);
        // Today: the one that starts today, the one already running, and the one without a date (it is not cut).
        expect(ids({ when: 'today' })).toEqual(['s1', 's4', 's5']);
        expect(ids({ when: 'week' })).toEqual(['s1', 's2', 's4', 's5']);
        expect(ids({ when: 'month' })).toEqual(['s1', 's2', 's4', 's5']);
        expect(ids({ maxExperience: 0 })).toEqual(['s1', 's4', 's5']);
        expect(ids({ maxExperience: 5 })).toEqual(['s1', 's2', 's4', 's5']);
        expect(ids({ certs: 'none' })).toEqual(['s1', 's4', 's5']);
        expect(ids({ specialty: 'Brakes', when: 'week', certs: 'none' })).toEqual(['s1', 's4']);
    });
    it('never lists an opening that is already over', () => {
        const now = new Date(2026, 11, 10, 15);
        const ids = (list: ReturnType<typeof o>[]) => filterOpenings(list, '', NO_JOB_FILTERS, now).map((x) => x.id);
        expect(ids([
            o('tomorrow', { startsOn: '2026-12-11', endsOn: '2026-12-11' }),
            o('yesterday', { startsOn: '2026-12-09', endsOn: '2026-12-09' }),
            o('running', { startsOn: '2026-12-08', endsOn: '2026-12-12' }),
            o('late-apply', { applyBy: '2026-12-09' }),
            o('expired', { expiresAt: new Date(2026, 11, 9).toISOString() }),
            o('open-ended', {}),
        ])).toEqual(['tomorrow', 'running', 'open-ended']);
    });

    it('filters by whether the technician already applied', () => {
        const mine = [o('p1', { applied: true }), o('p2', { applied: false }), o('p3', {})];
        const ids = (applied: 'yes' | 'no' | null) => filterOpenings(mine, '', { ...NO_JOB_FILTERS, applied }).map((x) => x.id);
        expect(ids('yes')).toEqual(['p1']);
        expect(ids('no')).toEqual(['p2', 'p3']);
        expect(ids(null)).toEqual(['p1', 'p2', 'p3']);
        expect(countJobFilters({ ...NO_JOB_FILTERS, applied: 'no' })).toBe(1);
    });
    it('lists the specialties on the board once each, A to Z', () => {
        expect(specialtiesOf([{ specialty: 'Engine' }, { specialty: ' Brakes ' }, { specialty: 'Engine' }, { specialty: null }, {}])).toEqual(['Brakes', 'Engine']);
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

describe('applicationAnswered', () => {
    it('is true only once the business contacted or showed interest, and only for an application of this technician', () => {
        expect(applicationAnswered({ applied: true, applicationStatus: 'contacted' })).toBe(true);
        expect(applicationAnswered({ applied: true, applicationStatus: 'interested' })).toBe(true);
        expect(applicationAnswered({ applied: true, applicationStatus: 'pending' })).toBe(false);
        expect(applicationAnswered({ applied: true })).toBe(false);
        expect(applicationAnswered({ applied: false, applicationStatus: 'contacted' })).toBe(false);
    });
});

describe('applicationAccepted', () => {
    it('is only the accepted state of an application that was sent', () => {
        expect(applicationAccepted({ applied: true, applicationStatus: 'accepted' })).toBe(true);
        expect(applicationAccepted({ applied: true, applicationStatus: 'interested' })).toBe(false);
        expect(applicationAccepted({ applied: false, applicationStatus: 'accepted' })).toBe(false);
        expect(applicationAccepted({ applied: true })).toBe(false);
    });
});

describe('applicationDeclined', () => {
    it('is only when the technician applied and the business passed', () => {
        expect(applicationDeclined({ applied: true, applicationStatus: 'rejected' })).toBe(true);
        expect(applicationDeclined({ applied: true, applicationStatus: 'pending' })).toBe(false);
        expect(applicationDeclined({ applied: true, applicationStatus: 'contacted' })).toBe(false);
        expect(applicationDeclined({ applied: true })).toBe(false);
        expect(applicationDeclined({ applied: false, applicationStatus: 'rejected' })).toBe(false);
    });
});
