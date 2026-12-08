import { vehicleName } from '../vehicle';

describe('vehicleName', () => {
    it('brings long capitalised words back and keeps the short ones', () => {
        expect(vehicleName('HUMMER H2 (2008)')).toBe('2008 Hummer H2');
        expect(vehicleName('AUDI Q7')).toBe('Audi Q7');
        expect(vehicleName('KIA SPORTAGE')).toBe('KIA Sportage');
    });
    it('leaves mixed case and empty values alone', () => {
        expect(vehicleName('2021 VW Tiguan')).toBe('2021 VW Tiguan');
        expect(vehicleName('Ford Mustang (2024)')).toBe('2024 Ford Mustang');
        expect(vehicleName(null)).toBe('');
        expect(vehicleName('')).toBe('');
    });
});
