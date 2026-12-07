import { vehicleName } from '../vehicle';

describe('vehicleName', () => {
    it('brings long capitalised words back and keeps the short ones', () => {
        expect(vehicleName('HUMMER H2 (2008)')).toBe('Hummer H2 (2008)');
        expect(vehicleName('AUDI Q7')).toBe('Audi Q7');
        expect(vehicleName('KIA SPORTAGE')).toBe('KIA Sportage');
    });
    it('leaves mixed case and empty values alone', () => {
        expect(vehicleName('2021 VW Tiguan')).toBe('2021 VW Tiguan');
        expect(vehicleName('Ford Mustang (2024)')).toBe('Ford Mustang (2024)');
        expect(vehicleName(null)).toBe('');
        expect(vehicleName('')).toBe('');
    });
});
