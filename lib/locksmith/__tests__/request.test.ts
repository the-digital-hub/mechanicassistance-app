import { isLocksmithRequest, locksmithDetailsOf } from '../request';

describe('locksmith request helpers', () => {
    it('knows a locksmith request by its assistance type or its type', () => {
        expect(isLocksmithRequest({ assistanceType: 'locksmith' })).toBe(true);
        expect(isLocksmithRequest({ type: 'locksmith' })).toBe(true);
        expect(isLocksmithRequest({ assistanceType: 'towing' })).toBe(false);
        expect(isLocksmithRequest(null)).toBe(false);
    });

    it('reads the details whether they come as an object or as a JSON string', () => {
        expect(locksmithDetailsOf({ locksmithDetails: { situation: 'locked_inside', lifeRiskDetected: true } })).toEqual({ situation: 'locked_inside', lifeRiskDetected: true });
        expect(locksmithDetailsOf({ locksmithDetails: '{"situation":"all_keys_lost","lifeRiskDetected":false}' })).toEqual({ situation: 'all_keys_lost', lifeRiskDetected: false });
    });

    it('gives null for details that are missing or unreadable', () => {
        expect(locksmithDetailsOf(null)).toBeNull();
        expect(locksmithDetailsOf({ locksmithDetails: null })).toBeNull();
        expect(locksmithDetailsOf({ locksmithDetails: 'not json' })).toBeNull();
        expect(locksmithDetailsOf({ locksmithDetails: '{"foo":1}' })).toBeNull();
    });
});
