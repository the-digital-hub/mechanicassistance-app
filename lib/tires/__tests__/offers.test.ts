import { asScheduled, isTireRequest } from '@/lib/tires/offers';
import { getTypeBar } from '@/components/ui/appointmentCardTheme';

describe('a Tire Center request after publishing', () => {
    it('is read as a scheduled one that stays recognisable as Tire Center', () => {
        const row = asScheduled({ id: 'r1', type: 'tires' });
        expect(row).toEqual({ id: 'r1', type: 'scheduled', assistanceType: 'tires' });
        expect(isTireRequest(row as never)).toBe(true);
        expect(getTypeBar(row as never).labelKey).toBe('appointments.list.card.type.tires');
    });

    it('leaves every other request as it came', () => {
        const row = { id: 'r2', type: 'scheduled', assistanceType: 'locksmith' };
        expect(asScheduled(row)).toBe(row);
        expect(asScheduled(null)).toBeNull();
    });
});
