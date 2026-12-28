import { canCancel, cancelAction, cancelGoesToDispute } from '../cancelPolicy';

describe('canCancel', () => {
    it('follows the status when the server says nothing', () => {
        expect(canCancel({ status: 'accepted' })).toBe(true);
        expect(canCancel({ status: 'started' })).toBe(true);
        expect(canCancel({ status: 'in_progress' })).toBe(true);
        expect(canCancel({ status: 'awaiting_confirmation' })).toBe(false);
        expect(canCancel({ status: 'disputed' })).toBe(false);
        expect(canCancel({ status: 'completed' })).toBe(false);
    });

    it('follows the server when it sends cancelConsequence', () => {
        expect(canCancel({ status: 'accepted', cancelConsequence: { allowed: false, outcome: 'closed' } })).toBe(false);
        expect(canCancel({ status: 'disputed', cancelConsequence: { allowed: true, outcome: 'review' } })).toBe(true);
        expect(canCancel({ status: 'awaiting_confirmation', cancelConsequence: { allowed: false, outcome: 'own_flow' } })).toBe(false);
    });
});

describe('cancelGoesToDispute', () => {
    it('is the work being under way, unless the server says what happens', () => {
        expect(cancelGoesToDispute({ status: 'started' })).toBe(true);
        expect(cancelGoesToDispute({ status: 'accepted' })).toBe(false);
        expect(cancelGoesToDispute({ status: 'accepted', cancelConsequence: { allowed: true, outcome: 'dispute' } })).toBe(true);
        expect(cancelGoesToDispute({ status: 'started', cancelConsequence: { allowed: true, outcome: 'review' } })).toBe(false);
    });
});

describe('cancelAction', () => {
    it('lets a technician withdraw an immediate or video offer the owner has not answered', () => {
        expect(cancelAction({ status: 'offered', source: 'assistance', assistanceType: 'immediate' }, true)).toBe('withdraw');
        expect(cancelAction({ status: 'offered', source: 'assistance', type: 'videocall' }, true)).toBe('withdraw');
    });

    it('does not treat a scheduled quote or a real appointment as an offer to withdraw', () => {
        expect(cancelAction({ status: 'offered', source: 'assistance', assistanceType: 'scheduled' }, true)).toBe('cancel');
        expect(cancelAction({ status: 'accepted', source: 'appointment' }, true)).toBe('cancel');
    });

    it('lets the owner cancel a request that already has an offer', () => {
        expect(cancelAction({ status: 'offered', source: 'assistance' }, false)).toBe('cancel');
        expect(cancelAction({ status: 'pending', source: 'assistance' }, false)).toBe('cancel');
    });

    it('offers nothing once the service is waiting for confirmation or is in dispute', () => {
        expect(cancelAction({ status: 'awaiting_confirmation' }, false)).toBeNull();
        expect(cancelAction({ status: 'disputed' }, true)).toBeNull();
    });
});
