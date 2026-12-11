import { yearFirst, yearFirstInCars } from '../vehicleText';

describe('yearFirst', () => {
    it('turns "Make Model (year)" around and leaves the right order alone', () => {
        expect(yearFirst('Ford Mustang (2024)')).toBe('2024 Ford Mustang');
        expect(yearFirst('2021 VW Tiguan')).toBe('2021 VW Tiguan');
        expect(yearFirst('Ford Mustang')).toBe('Ford Mustang');
        expect(yearFirst(null)).toBe('');
    });
    it('rewrites every car in a response, nested or not, and nothing else', () => {
        expect(yearFirstInCars({ data: [{ car: 'BMW 530i (2019)', title: 'Tires (2019)' }], car: 'Kia Soul (2015)' }))
            .toEqual({ data: [{ car: '2019 BMW 530i', title: 'Tires (2019)' }], car: '2015 Kia Soul' });
    });
});
