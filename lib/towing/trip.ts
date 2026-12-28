import { parseTowingDetails } from './draft';

const KM_PER_MILE = 1.609344;

export interface TowingTrip {
    /** Where the vehicle goes. `null` when the request has no destination at all. */
    destination: { kind: 'address'; address: string } | { kind: 'tbd' } | null;
    /** The truck the backend recommended, as words ("flatbed", "wheel lift"). */
    truckType: string | null;
    /** The drive from the pickup to the destination, when the backend worked it out. */
    miles: number | null;
    minutes: number | null;
}

function words(value: string): string {
    const text = value.replace(/[_-]+/g, ' ').trim().toLowerCase();
    return text ? text.charAt(0).toUpperCase() + text.slice(1) : '';
}

/** What an accepted tow shows besides the pickup: the destination, the truck and the route. Null when it is not a tow or has nothing to show. */
export function towingTrip(raw: unknown): TowingTrip | null {
    const details = parseTowingDetails(raw);
    if (!details) return null;
    const address = typeof details.destinationAddress === 'string' ? details.destinationAddress.trim() : '';
    const destination: TowingTrip['destination'] = details.destinationTBD ? { kind: 'tbd' } : address ? { kind: 'address', address } : null;
    const km = typeof details.routeDistanceKm === 'number' && details.routeDistanceKm > 0 ? details.routeDistanceKm : null;
    const minutes = typeof details.routeEtaMinutes === 'number' && details.routeEtaMinutes > 0 ? Math.round(details.routeEtaMinutes) : null;
    return {
        destination,
        truckType: typeof details.recommendedTruckType === 'string' && details.recommendedTruckType.trim() ? words(details.recommendedTruckType) : null,
        miles: km !== null ? Math.round((km / KM_PER_MILE) * 10) / 10 : null,
        minutes,
    };
}
