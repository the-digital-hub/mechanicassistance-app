import { serviceAmountOf } from '../customer-total';

describe('serviceAmountOf', () => {
    it('uses the closed figure the backend sends', () => {
        expect(serviceAmountOf({ serviceAmount: '175.00' })).toBe('175.00');
    });

    it('sums the old base amount and fees when the closed figure is absent', () => {
        expect(serviceAmountOf({ baseAmount: '150.00', fees: '25.00' })).toBe('175.00');
        expect(serviceAmountOf({ baseAmount: '33.33', fees: '7.50' })).toBe('40.83');
    });

    it('does not break on a total with neither', () => {
        expect(serviceAmountOf({})).toBe('0.00');
    });
});
