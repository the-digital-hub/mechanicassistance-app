import { act, render, waitFor } from '@testing-library/react-native';
import React from 'react';

import { AppointmentsProvider, useAppointments } from '../AppointmentsContext';

let mockUser: { id: string; role: string; towMode?: boolean } = { id: 'u1', role: 'mechanic' };

jest.mock('@/context/UserContext', () => ({ useUser: () => ({ user: mockUser }) }));
jest.mock('../SocketContext', () => ({ useSocket: () => ({ socket: null, lastMessage: null }) }));
jest.mock('@/lib/dao/PricingDAO', () => ({ pricingDAO: { getRequestIssuesBatch: jest.fn().mockResolvedValue({}) } }));
jest.mock('@/lib/dao/AppointmentDAO', () => ({
    appointmentDAO: {
        getAll: jest.fn().mockResolvedValue([
            { id: 'a-tow', status: 'accepted', assistanceType: 'towing', type: 'towing', title: 'Tow', date: '2026-12-16T10:00:00Z', mechanicId: 'u1' },
            { id: 'a-fix', status: 'accepted', assistanceType: 'immediate', type: 'immediate', title: 'Fix', date: '2026-12-16T11:00:00Z', mechanicId: 'u1' },
        ]),
    },
}));
jest.mock('@/lib/dao/AssistanceDAO', () => ({ assistanceDAO: { getAll: jest.fn().mockResolvedValue([]) } }));

let latest: ReturnType<typeof useAppointments>;
function Probe() {
    latest = useAppointments();
    return null;
}

describe('appointments in the tow mode', () => {
    it('shows only tow jobs in the tow mode and gives the others back when it is left, with no new fetch', async () => {
        mockUser = { id: 'u1', role: 'mechanic' };
        const tree = render(<AppointmentsProvider><Probe /></AppointmentsProvider>);
        await waitFor(() => expect(latest.appointments.length).toBe(2));

        mockUser = { id: 'u1', role: 'mechanic', towMode: true };
        await act(async () => { tree.rerender(<AppointmentsProvider><Probe /></AppointmentsProvider>); });
        expect(latest.appointments.map((a) => a.id)).toEqual(['a-tow']);
        expect(latest.getActiveRequests().map((a) => a.id)).toEqual(['a-tow']);
        expect(latest.getUpcoming().map((a) => a.id)).toEqual(['a-tow']);

        mockUser = { id: 'u1', role: 'mechanic' };
        await act(async () => { tree.rerender(<AppointmentsProvider><Probe /></AppointmentsProvider>); });
        expect(latest.appointments.map((a) => a.id).sort()).toEqual(['a-fix', 'a-tow']);
    });
});
