import { sentenceCase } from '../sentenceCase';

describe('sentenceCase', () => {
    it('brings a title in capitals down to a sentence', () => {
        expect(sentenceCase('ELECTRICAL SYSTEM:WIRING')).toBe('Electrical system: wiring');
        expect(sentenceCase('VISIBILITY:WINDSHIELD WIPER/WASHER:MOTOR')).toBe('Visibility: windshield wiper/washer: motor');
        expect(sentenceCase('EXTERIOR LIGHTING')).toBe('Exterior lighting');
    });
    it('keeps acronyms in capitals', () => {
        expect(sentenceCase('ABS MODULE AND GPS')).toBe('ABS module and GPS');
    });
    it('leaves text that already has lowercase letters alone, and handles empty values', () => {
        expect(sentenceCase('Oil Change')).toBe('Oil Change');
        expect(sentenceCase('Brake inspection')).toBe('Brake inspection');
        expect(sentenceCase('')).toBe('');
        expect(sentenceCase(null)).toBe('');
        expect(sentenceCase('26V547000')).toBe('26V547000');
    });
});
