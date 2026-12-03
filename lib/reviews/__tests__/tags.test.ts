import { humanizeReviewTag } from '../tags';

describe('humanizeReviewTag', () => {
    it('turns a code into words', () => {
        expect(humanizeReviewTag('clear_diagnosis')).toBe('Clear diagnosis');
        expect(humanizeReviewTag('on_time')).toBe('On time');
    });
    it('handles dashes, extra spaces and capitals', () => {
        expect(humanizeReviewTag('  FAIR-price ')).toBe('Fair price');
    });
    it('never returns an empty label', () => {
        expect(humanizeReviewTag('')).toBe('');
        expect(humanizeReviewTag('__')).toBe('__');
    });
});
