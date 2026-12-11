jest.mock('../../modules/live-activity', () => ({
    liveActivitySupported: jest.fn(() => true),
    startLiveActivity: jest.fn(async () => true),
    updateLiveActivity: jest.fn(async () => true),
    endLiveActivity: jest.fn(async () => true),
    onLiveActivityPushToken: jest.fn(),
}));
jest.mock('../dao/NotificationDAO', () => ({
    notificationDAO: { registerLiveActivity: jest.fn(async () => undefined), unregisterLiveActivity: jest.fn(async () => true) },
}));

import { apnsEnvironment, applyLiveActivityEvent, isEndingStatus, labelsFor, liveStatusOf, startLiveActivityTokenSync } from '../liveActivity/liveActivity';
import * as mockModuleImport from '../../modules/live-activity';
import { notificationDAO } from '../dao/NotificationDAO';

const mockModule = jest.mocked(mockModuleImport);
const mockDao = jest.mocked(notificationDAO);

const labels = labelsFor((k) => k);

beforeEach(() => jest.clearAllMocks());

describe('liveStatusOf', () => {
    it('maps the progress statuses and both spellings of canceled', () => {
        expect(liveStatusOf('en route')).toBe('en_route');
        expect(liveStatusOf('arrived')).toBe('arrived');
        expect(liveStatusOf('started')).toBe('started');
        expect(liveStatusOf('completed')).toBe('completed');
        expect(liveStatusOf('cancelled')).toBe('canceled');
        expect(liveStatusOf('canceled')).toBe('canceled');
    });
    it('is null for anything else', () => {
        expect(liveStatusOf('offered')).toBeNull();
        expect(liveStatusOf(undefined)).toBeNull();
        expect(liveStatusOf(4)).toBeNull();
    });
});

describe('labelsFor', () => {
    it('has a text for every status the server can push, plus the step template', () => {
        expect(Object.keys(labels).sort()).toEqual(['arrived', 'canceled', 'completed', 'en_route', 'redirected', 'started', 'step']);
        expect(labels.en_route).toBe('liveActivity.en_route');
    });
});

describe('applyLiveActivityEvent', () => {
    it('starts the card on a progress status', async () => {
        await applyLiveActivityEvent({ requestId: 'r1', status: 'en_route', counterpartName: 'Carlos', labels, at: 100 });
        expect(mockModule.startLiveActivity).toHaveBeenCalledWith({ requestId: 'r1', counterpartName: 'Carlos', labels, status: 'en_route', updatedAt: 100 });
        expect(mockModule.endLiveActivity).not.toHaveBeenCalled();
    });

    it('shows the last state and ends the card on a final status', async () => {
        await applyLiveActivityEvent({ requestId: 'r1', status: 'completed', labels, at: 200 });
        expect(mockModule.updateLiveActivity).toHaveBeenCalledWith('r1', 'completed', 200);
        expect(mockModule.endLiveActivity).toHaveBeenCalledWith('r1');
        expect(isEndingStatus('canceled')).toBe(true);
        expect(isEndingStatus('started')).toBe(false);
    });

    it('does nothing where Live Activities are not available', async () => {
        mockModule.liveActivitySupported.mockReturnValueOnce(false);
        await applyLiveActivityEvent({ requestId: 'r1', status: 'started', labels });
        expect(mockModule.startLiveActivity).not.toHaveBeenCalled();
    });
});

describe('token sync', () => {
    it('registers each token ActivityKit hands over, with the build environment, and unregisters it when the card ends', async () => {
        startLiveActivityTokenSync();
        const listener = mockModule.onLiveActivityPushToken.mock.calls[0][0] as (e: { requestId: string; token: string }) => void;
        listener({ requestId: 'r9', token: 'abcdef' });
        expect(mockDao.registerLiveActivity).toHaveBeenCalledWith({ requestId: 'r9', pushToken: 'abcdef', environment: apnsEnvironment() });
        await applyLiveActivityEvent({ requestId: 'r9', status: 'canceled', labels });
        expect(mockDao.unregisterLiveActivity).toHaveBeenCalledWith('abcdef');
    });
});
