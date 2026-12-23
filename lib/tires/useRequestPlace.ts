import * as Location from 'expo-location';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { Address } from '@/lib/dao/interfaces';
import { getCurrentPositionOrNull } from '@/lib/location/currentPosition';
import type { ScheduledLocation } from '@/lib/scheduled/draft';

/** Choosing the place of a request: a saved address or the phone's position. Same behaviour as the scheduled request. */
export function useRequestPlace(onPick: (location: ScheduledLocation) => void) {
    const { t } = useTranslation();
    const [locating, setLocating] = useState(false);
    const [locationError, setLocationError] = useState<string | null>(null);

    const pickSavedAddress = async (a: Address) => {
        setLocationError(null);
        let lat = a.locationLat;
        let lng = a.locationLng;
        if (lat === undefined || lng === undefined) {
            setLocating(true);
            try {
                const results = await Location.geocodeAsync([a.street, a.city, a.state, a.zip].filter(Boolean).join(', '));
                if (results[0]) {
                    lat = results[0].latitude;
                    lng = results[0].longitude;
                }
            } catch (error) {
                console.warn('Geocoding a saved address failed', error);
            } finally {
                setLocating(false);
            }
        }
        if (lat === undefined || lng === undefined) {
            setLocationError(t('scheduled.location.noCoords'));
            return;
        }
        const line = [a.street, a.apartment, a.city, [a.state, a.zip].filter(Boolean).join(' ')].filter(Boolean).join(', ');
        onPick({ source: 'saved', addressId: a.id, label: '', line, lat, lng, zip: a.zip ?? '' });
    };

    const useCurrentLocation = async () => {
        setLocationError(null);
        setLocating(true);
        try {
            const permission = await Location.requestForegroundPermissionsAsync();
            if (permission.status !== 'granted') {
                setLocationError(t('scheduled.location.permissionDenied'));
                return;
            }
            const position = await getCurrentPositionOrNull();
            if (!position) {
                setLocationError(t('scheduled.location.unavailable'));
                return;
            }
            const { latitude, longitude } = position.coords;
            let line = t('scheduled.location.currentLocation');
            let zip = '';
            try {
                const [a] = await Location.reverseGeocodeAsync({ latitude, longitude });
                if (a) {
                    const street = `${a.streetNumber || ''} ${a.street || ''}`.trim();
                    line = [street, a.city, a.region].filter(Boolean).join(', ') || line;
                    zip = a.postalCode || '';
                }
            } catch {
                // The coordinates are what matters.
            }
            onPick({ source: 'current', label: '', line, lat: latitude, lng: longitude, zip });
        } catch (error) {
            console.warn('Could not get the current location', error);
            setLocationError(t('scheduled.location.locationFailed'));
        } finally {
            setLocating(false);
        }
    };

    return { locating, locationError, pickSavedAddress, useCurrentLocation };
}
