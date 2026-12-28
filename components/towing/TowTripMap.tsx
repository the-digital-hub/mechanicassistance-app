import type { TripMapData, TripPoint } from '@/lib/towing/tripMap';

interface TowTripMapProps {
    pickup: TripPoint;
    trip: TripMapData;
    seed: string;
    height?: number;
    exact?: boolean;
    onOpenMaps?: () => void;
}

/** Web has no react-native-maps: the route card is native only. */
export function TowTripMap(_props: TowTripMapProps) {
    return null;
}
