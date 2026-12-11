import { emptyDraft, vehicleText, windowText } from '@/lib/scheduled/draft';

describe('what the review and sent screens say', () => {
    it('puts the mileage under the vehicle with thousands separators', () => {
        expect(vehicleText('HUMMER H2 (2008)', '118500')).toBe('HUMMER H2 (2008)\n118,500 mi');
        expect(vehicleText('HUMMER H2 (2008)', '')).toBe('HUMMER H2 (2008)');
    });
    it('puts the days on one line and the hours under them', () => {
        const draft = { ...emptyDraft(), dateMode: 'range' as const, date: '2026-12-04', dateTo: '2026-12-09', fromMin: 540, toMin: 990 };
        expect(windowText(draft, new Date(2026, 11, 2), 'today')).toBe('Fri, Dec 4 – Wed, Dec 9\n9:00 AM – 4:30 PM');
    });
});
