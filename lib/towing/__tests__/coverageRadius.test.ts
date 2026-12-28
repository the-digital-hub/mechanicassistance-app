import AsyncStorage from '@react-native-async-storage/async-storage';

import { COVERAGE_MAX_MILES, clampCoverage, getCoverageRadius, setCoverageRadius } from '../coverageRadius';

beforeEach(async () => {
    await AsyncStorage.clear();
});

describe('tow coverage radius', () => {
    it('is the 100-mile maximum until one is chosen, and with no account', async () => {
        expect(await getCoverageRadius('u1')).toBe(COVERAGE_MAX_MILES);
        expect(await getCoverageRadius(undefined)).toBe(COVERAGE_MAX_MILES);
    });

    it('keeps what was chosen, per account', async () => {
        await setCoverageRadius('u1', 40);
        expect(await getCoverageRadius('u1')).toBe(40);
        expect(await getCoverageRadius('u2')).toBe(COVERAGE_MAX_MILES);
    });

    it('never goes past 1..100, whatever was stored or asked for', async () => {
        expect(clampCoverage(0)).toBe(1);
        expect(clampCoverage(250)).toBe(100);
        expect(clampCoverage(12.6)).toBe(13);
        await setCoverageRadius('u1', 250);
        expect(await getCoverageRadius('u1')).toBe(100);
        await AsyncStorage.setItem('towing.coverageRadius.v1.u1', 'not a number');
        expect(await getCoverageRadius('u1')).toBe(100);
    });

    it('does not write anything without an account', async () => {
        await setCoverageRadius(undefined, 40);
        expect(await AsyncStorage.getAllKeys()).toEqual([]);
    });
});
