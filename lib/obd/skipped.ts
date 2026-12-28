import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * The technician can say they will not upload the scanner report of a closed on-site service (they do not have it, or cannot). Kept on this
 * phone for now: the server has no such state for a visit yet (backlog AZ-like request, "skipped" for on-site visits), so a phone that
 * reinstalls the app asks again. Quiet on purpose: what matters is that the scan arrives.
 */
const key = (appointmentId: string) => `obd_onsite_skipped_v1:${appointmentId}`;

export async function isObdSkipped(appointmentId: string): Promise<boolean> {
    try {
        return (await AsyncStorage.getItem(key(appointmentId))) === '1';
    } catch {
        return false;
    }
}

export async function setObdSkipped(appointmentId: string, skipped: boolean): Promise<void> {
    try {
        if (skipped) await AsyncStorage.setItem(key(appointmentId), '1');
        else await AsyncStorage.removeItem(key(appointmentId));
    } catch {
        // Best effort: the choice is only a convenience on this phone.
    }
}
