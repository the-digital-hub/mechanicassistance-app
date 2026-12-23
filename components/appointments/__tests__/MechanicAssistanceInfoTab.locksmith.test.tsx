import React from 'react';
import { render, waitFor } from '@testing-library/react-native';

const mockGetById = jest.fn();
const mockFix = jest.fn();
let mockRouteKm: number | null = null;
const mockRouteDistance = () => mockRouteKm;

jest.mock('react-i18next', () => ({
    useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'en' } }),
}));
jest.mock('expo-location', () => ({
    requestForegroundPermissionsAsync: jest.fn(async () => ({ status: 'granted' })),
    getLastKnownPositionAsync: jest.fn(async () => null),
    watchPositionAsync: jest.fn(async () => ({ remove: jest.fn() })),
    Accuracy: { Balanced: 3, High: 4 },
}));
jest.mock('@/lib/location/currentPosition', () => ({ getCurrentPositionOrNull: (...args: unknown[]) => mockFix(...args) }));
jest.mock('@/lib/dao/AssistanceDAO', () => ({ assistanceDAO: { getById: (...args: unknown[]) => mockGetById(...args) } }));
jest.mock('@/hooks/useAppointmentEta', () => ({
    formatEtaTime: () => '',
    useAppointmentEta: () => ({ minutesAway: null, distanceKm: mockRouteDistance(), etaTime: null, loading: false, polyline: null }),
}));
jest.mock('@/components/appointments/owner/OwnerRouteMap', () => ({ OwnerRouteMap: () => null }));
jest.mock('@/components/video/VideoCallZoneNote', () => ({ VideoCallZoneNote: () => null }));
jest.mock('@/lib/maps/directions', () => ({ openDirections: jest.fn() }));
jest.mock('@/lib/ui/remoteAddress', () => ({ localizedAddress: (a: string) => a }));
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));

import { MechanicAssistanceInfoTab } from '../MechanicAssistanceInfoTab.native';

const BASE = {
    id: 'r1',
    assistanceType: 'locksmith',
    status: 'accepted',
    car: '2008 HUMMER H2',
    address: '123 Main St, Weston, FL 33326',
    zip: '33326',
    locationLat: 26.1,
    locationLng: -80.4,
    notes: 'perro inside',
};

describe('the Details tab of a locksmith appointment', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        mockFix.mockResolvedValue({ coords: { latitude: 26.0, longitude: -80.3 } });
        mockGetById.mockResolvedValue(null);
        mockRouteKm = null;
    });

    it('says what happened (the situation) where a car issue would go, with the situation\'s own label', () => {
        const tree = render(<MechanicAssistanceInfoTab appointment={{ ...BASE, locksmithDetails: { situation: 'keys_locked_inside', lifeRiskDetected: false } }} section="vehicle" />);
        expect(tree.getByText('locksmithDashboard.list.situation')).toBeTruthy();
        expect(tree.getByText('locksmith.situation.options.keys_locked_inside.title')).toBeTruthy();
        expect(tree.queryByText('appointments.detail.info.carIssue')).toBeNull();
        expect(mockGetById).not.toHaveBeenCalled();
    });

    it('reads the situation from the request when the appointment row does not carry it', async () => {
        mockGetById.mockResolvedValue({ id: 'r1', locksmithDetails: JSON.stringify({ situation: 'all_keys_lost', lifeRiskDetected: false }) });
        const tree = render(<MechanicAssistanceInfoTab appointment={BASE} section="vehicle" />);
        await waitFor(() => expect(tree.getByText('locksmith.situation.options.all_keys_lost.title')).toBeTruthy());
        expect(mockGetById).toHaveBeenCalledWith('r1');
    });

    it('keeps the dash while the situation is unknown, instead of failing', async () => {
        mockGetById.mockRejectedValue(new Error('offline'));
        const tree = render(<MechanicAssistanceInfoTab appointment={BASE} section="vehicle" />);
        await waitFor(() => expect(mockGetById).toHaveBeenCalled());
        expect(tree.getByText('—')).toBeTruthy();
    });

    it('fills the distance from a real fix of the phone, not only the last known position', async () => {
        const tree = render(<MechanicAssistanceInfoTab appointment={{ ...BASE, locksmithDetails: { situation: 'keys_locked_inside', lifeRiskDetected: false } }} section="vehicle" />);
        await waitFor(() => expect(tree.getByText('appointments.list.card.distanceApprox')).toBeTruthy());
        expect(tree.queryByText('appointments.list.card.notAvailable')).toBeNull();
    });

    it('shows the unavailable text when there is no fix at all', async () => {
        mockFix.mockResolvedValue(null);
        const tree = render(<MechanicAssistanceInfoTab appointment={{ ...BASE, locksmithDetails: { situation: 'keys_locked_inside', lifeRiskDetected: false } }} section="vehicle" />);
        await waitFor(() => expect(mockFix).toHaveBeenCalled());
        expect(tree.getByText('appointments.list.card.notAvailable')).toBeTruthy();
    });

    it('uses the route distance the backend worked out when the phone gives no position', async () => {
        mockFix.mockResolvedValue(null);
        mockRouteKm = 8;
        const tree = render(<MechanicAssistanceInfoTab appointment={{ ...BASE, locksmithDetails: { situation: 'keys_locked_inside', lifeRiskDetected: false } }} section="vehicle" />);
        await waitFor(() => expect(mockFix).toHaveBeenCalled());
        expect(tree.getByText('appointments.list.card.distanceApprox')).toBeTruthy();
        expect(tree.queryByText('appointments.list.card.notAvailable')).toBeNull();
    });

    it('does not touch a technician appointment: it keeps the car issue and never reads a locksmith request', () => {
        const tree = render(<MechanicAssistanceInfoTab appointment={{ ...BASE, assistanceType: 'immediate', vehicleIssues: [{ name: 'Brakes' }] }} section="vehicle" />);
        expect(tree.getByText('appointments.detail.info.carIssue')).toBeTruthy();
        expect(tree.getByText('Brakes')).toBeTruthy();
        expect(tree.queryByText('locksmithDashboard.list.situation')).toBeNull();
        expect(mockGetById).not.toHaveBeenCalled();
    });
});
