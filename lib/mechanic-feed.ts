import * as Location from 'expo-location';
import { ensureForegroundLocationPermission } from '@/lib/location/foregroundPermission';

/**
 * The last feeds this technician loaded, kept while the app runs and keyed by user (another account never sees them). The dashboard
 * fills them; the Requests tab starts from them, so opening it shows the cards at once while it refreshes, not a placeholder.
 */
export const feedCache: { userId: string | null; items: import('@/lib/dao/interfaces').AssistanceRequest[] } = { userId: null, items: [] };
export const marketplaceCache: { userId: string | null; items: import('@/lib/dao/interfaces').AssistanceRequest[] } = { userId: null, items: [] };

/** Mechanics see requests within this radius of their current location. */
export const MECHANIC_RADIUS_KM = 1000;

/** Best-effort current GPS coords; null if permission denied or lookup fails. */
export async function getCurrentCoords(): Promise<{
  latitude: number;
  longitude: number;
} | null> {
  try {
    if (!(await ensureForegroundLocationPermission())) return null;
    // On Android getCurrentPositionAsync can wait forever for a fix (indoors, no GPS signal), and both mechanic feeds sit behind it on a
    // full-screen spinner. The last known position answers at once; otherwise a fresh fix gets a few seconds, after which the feed loads without a geo center.
    const last = await Location.getLastKnownPositionAsync().catch(() => null);
    if (last) return { latitude: last.coords.latitude, longitude: last.coords.longitude };
    const loc = await Promise.race([
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 5000)),
    ]);
    if (!loc) return null;
    return { latitude: loc.coords.latitude, longitude: loc.coords.longitude };
  } catch {
    return null;
  }
}

/**
 * Query filters for a mechanic's pending-request feed.
 *
 * Shared by the assist tab and the dashboard on purpose: they used to ask the
 * backend different questions — the dashboard sent a geo center, assist sent
 * none — so the same account saw two different feeds and neither reading was
 * wrong. Without location permission the geo keys are simply absent, which the
 * backend reads as "no center" rather than as an empty radius.
 */
export async function buildMechanicFeedFilters(): Promise<
  Record<string, string | number>
> {
  const filters: Record<string, string | number> = { status: 'pending' };
  const coords = await getCurrentCoords();

  if (coords) {
    filters.lat = coords.latitude;
    filters.lng = coords.longitude;
    filters.radiusKm = MECHANIC_RADIUS_KM;
  }

  return filters;
}
