import { TABLET_COLUMN_WIDTH, TABLET_MIN_WIDTH, tabletColumnWidth } from '../tablet';

describe('tabletColumnWidth', () => {
    it('is null in a phone-sized window, so the app fills it', () => {
        expect(tabletColumnWidth(390)).toBeNull();
        expect(tabletColumnWidth(440)).toBeNull();
        expect(tabletColumnWidth(TABLET_MIN_WIDTH - 1)).toBeNull();
    });

    it('fills a tablet-sized window up to the maximum width, never wider than the window', () => {
        expect(tabletColumnWidth(820)).toBe(820);
        expect(tabletColumnWidth(1032)).toBe(1032);
        expect(tabletColumnWidth(1366)).toBe(TABLET_COLUMN_WIDTH);
        expect(tabletColumnWidth(TABLET_MIN_WIDTH)).toBe(Math.min(TABLET_COLUMN_WIDTH, TABLET_MIN_WIDTH));
    });
});
