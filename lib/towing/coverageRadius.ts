import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

/** Same bounds as the technician's service radius; 100 is also what the server uses to reach providers with a tow push (MA-719). */
export const COVERAGE_MIN_MILES = 1;
export const COVERAGE_MAX_MILES = 100;

const KEY = 'towing.coverageRadius.v1';

export const clampCoverage = (miles: number): number => Math.max(COVERAGE_MIN_MILES, Math.min(COVERAGE_MAX_MILES, Math.round(miles)));

/**
 * How far from where the provider is the tow list reaches. Kept on the phone, per account: the server does not store a radius for a
 * tow base yet (`organization_branches` rejects `coverageRadiusMiles`), so it only narrows what this app lists. Never set → the maximum.
 */
export async function getCoverageRadius(scope: string | undefined): Promise<number> {
    if (!scope) return COVERAGE_MAX_MILES;
    try {
        const raw = await AsyncStorage.getItem(`${KEY}.${scope}`);
        const parsed = raw == null ? NaN : Number(raw);
        return Number.isFinite(parsed) ? clampCoverage(parsed) : COVERAGE_MAX_MILES;
    } catch {
        return COVERAGE_MAX_MILES;
    }
}

export async function setCoverageRadius(scope: string | undefined, miles: number): Promise<void> {
    if (!scope) return;
    await AsyncStorage.setItem(`${KEY}.${scope}`, String(clampCoverage(miles))).catch(() => undefined);
}

/** The saved radius, read again each time the screen comes to front so a change made on another screen shows up. */
export function useCoverageRadius(scope: string | undefined): { miles: number; loaded: boolean } {
    const [state, setState] = useState({ miles: COVERAGE_MAX_MILES, loaded: false });
    useFocusEffect(useCallback(() => {
        let alive = true;
        void getCoverageRadius(scope).then((miles) => {
            if (alive) setState({ miles, loaded: true });
        });
        return () => {
            alive = false;
        };
    }, [scope]));
    return state;
}
