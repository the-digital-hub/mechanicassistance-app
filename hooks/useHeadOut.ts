import { useAppointments } from '@/context/AppointmentsContext';
import { ApiError } from '@/lib/api/types';
import { onSiteDAO } from '@/lib/dao/OnSiteDAO';
import * as Location from 'expo-location';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Platform } from 'react-native';
import { appAlert } from '@/lib/ui/appAlert';

function confirmLocationDisclosure(t: (k: string) => string): Promise<boolean> {
    return new Promise((resolve) => {
        appAlert(
            t('appointments.backgroundLocation.disclosureTitle'),
            t('appointments.backgroundLocation.disclosureBody'),
            [
                { text: t('appointments.backgroundLocation.disclosureNotNow'), style: 'cancel', onPress: () => resolve(false) },
                { text: t('appointments.backgroundLocation.disclosureContinue'), onPress: () => resolve(true) },
            ],
            { cancelable: true, onDismiss: () => resolve(false) },
        );
    });
}

/**
 * "Head out": the mechanic left for the vehicle. Until then the job is accepted
 * but nobody follows them — no position shared, no live ETA. Shared by the
 * appointment detail screen and the dashboard's active-job card.
 *
 * `departedNow` covers the gap until the refreshed appointment arrives.
 */
export function useHeadOut() {
    const { t } = useTranslation();
    const { refresh: refreshAppointments } = useAppointments();
    const [departedNow, setDepartedNow] = useState<string | null>(null);
    const [headingOut, setHeadingOut] = useState(false);

    const headOut = async (appointmentId: string) => {
        if (headingOut) return;
        setHeadingOut(true);
        try {
            // Ask now, while the mechanic is looking: the broadcast starts as soon as departedAt is set.
            // "Allow all the time" is required: the customer must keep seeing the mechanic while
            // they drive with the app in the background or the phone locked.
            // Google Play: a prominent disclosure must come before the background-location prompt.
            if (Platform.OS === 'android') {
                const { status: current } = await Location.getBackgroundPermissionsAsync();
                if (current !== 'granted' && !(await confirmLocationDisclosure(t))) return;
            }
            const { status: perm } = await Location.requestForegroundPermissionsAsync();
            const { status: bgPerm } =
                perm === 'granted' ? await Location.requestBackgroundPermissionsAsync() : { status: perm };
            if (bgPerm !== 'granted') {
                appAlert(
                    t('appointments.detail.locationNeededTitle'),
                    t(Platform.OS === 'android' ? 'appointments.detail.locationAlwaysNeededAndroid' : 'appointments.detail.locationAlwaysNeeded'),
                    [
                        { text: t('appointments.detail.cancelOpenSettings'), style: 'cancel' },
                        { text: t('appointments.detail.openSettings'), onPress: () => Linking.openSettings() },
                    ],
                );
                return;
            }
            const res = await onSiteDAO.depart(appointmentId);
            setDepartedNow(res.departedAt);
            refreshAppointments();
        } catch (error) {
            const code = error instanceof ApiError && error.apiError && typeof error.apiError === 'object' ? (error.apiError as { code?: unknown }).code : undefined;
            // A far scheduled job opens its address and customer 2 h before the arrival (MA-677): the server says so with details_not_open.
            const message = code === 'details_not_open'
                ? t('appointments.detail.headOutTooEarly')
                : error instanceof ApiError && error.apiMessage ? error.apiMessage : t('appointments.detail.headOutFailed');
            appAlert(t('appointments.videoCall.errorTitle'), message);
        } finally {
            setHeadingOut(false);
        }
    };

    return { headOut, headingOut, departedNow };
}
