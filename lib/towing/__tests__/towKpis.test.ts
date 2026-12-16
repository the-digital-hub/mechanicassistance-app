import { towEarnings } from '../towKpis';

describe('towEarnings', () => {
    it('keeps only the earnings of tow requests', () => {
        const items = [
            { id: 'e1', assistanceRequestId: 'tow-1' },
            { id: 'e2', assistanceRequestId: 'fix-1' },
            { id: 'e3', assistanceRequestId: 'tow-2' },
        ];
        expect(towEarnings(items, new Set(['tow-1', 'tow-2'])).map((e) => e.id)).toEqual(['e1', 'e3']);
    });

    it('keeps none while the tow requests are not known yet', () => {
        expect(towEarnings([{ assistanceRequestId: 'tow-1' }], new Set())).toEqual([]);
    });
});
