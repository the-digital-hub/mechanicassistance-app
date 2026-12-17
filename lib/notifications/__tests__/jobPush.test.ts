jest.mock('@react-native-firebase/messaging', () => ({
    AuthorizationStatus: { AUTHORIZED: 1, PROVISIONAL: 2 },
    deleteToken: jest.fn(), getMessaging: jest.fn(), getToken: jest.fn(), hasPermission: jest.fn(), onTokenRefresh: jest.fn(),
    requestPermission: jest.fn(), setBackgroundMessageHandler: jest.fn(),
}));
jest.mock('../../../modules/app-badge', () => ({ requestPostNotifications: jest.fn() }));

import { routeForPush } from '../push';

describe('job opening push', () => {
    const tech = { id: 'm1', role: 'mechanic' as const };
    it('leads the technician to the opening, or to the board when it does not say which', () => {
        expect(routeForPush({ kind: 'job_opening', jobId: 'j9' }, tech)).toEqual({ pathname: '/job-detail', params: { id: 'j9' } });
        expect(routeForPush({ kind: 'job_opening' }, tech)).toBe('/jobs');
        // The shop answered the application: the same opening.
        expect(routeForPush({ kind: 'job_application_update', jobId: 'j9' }, tech)).toEqual({ pathname: '/job-detail', params: { id: 'j9' } });
        expect(routeForPush({ kind: 'job_application_update' }, tech)).toBe('/jobs');
        expect(routeForPush({ kind: 'job_application_update', jobId: 'j9' }, { id: 'u1', role: 'user' })).toBeNull();
    });
    it('leads a vehicle owner nowhere', () => {
        expect(routeForPush({ kind: 'job_opening', jobId: 'j9' }, { id: 'u1', role: 'user' })).toBeNull();
    });
});

describe('parts approval push', () => {
    it('leads the owner (asked to approve) and the technician (answered) to the visit', () => {
        const to = { pathname: '/appointments/[id]', params: { id: 'a1' } };
        expect(routeForPush({ kind: 'parts_request_created', appointmentId: 'a1' }, { id: 'u1', role: 'user' })).toEqual(to);
        expect(routeForPush({ kind: 'parts_request_approved', appointmentId: 'a1' }, { id: 'm1', role: 'mechanic' })).toEqual(to);
        expect(routeForPush({ kind: 'parts_request_rejected', appointmentId: 'a1' }, { id: 'm1', role: 'mechanic' })).toEqual(to);
    });
    it('ignores them on the other side', () => {
        expect(routeForPush({ kind: 'parts_request_created', appointmentId: 'a1' }, { id: 'm1', role: 'mechanic' })).toBeNull();
        expect(routeForPush({ kind: 'parts_request_approved', appointmentId: 'a1' }, { id: 'u1', role: 'user' })).toBeNull();
    });
});
