/**
 * The one rule for calling off a request, on both sides.
 *
 * Cancelling is possible at every step up to the close-out (which has its own confirm / dispute). The server says what a cancellation
 * does (`cancelConsequence`, on GET /api/appointments/:id): when it is there, the app follows it; until then the status decides.
 */

/** What cancelling does for whoever reads it: `free`, `free_until` (free until `freeUntil`), `dispute` (the hold stays, support decides), `review` (staff reviews it), `own_flow` (awaiting_confirmation / disputed: confirm or dispute instead) and `closed`. */
export type CancelOutcome = 'free' | 'free_until' | 'dispute' | 'review' | 'own_flow' | 'closed';

export interface CancelConsequence {
    allowed: boolean;
    outcome: CancelOutcome;
    freeUntil?: string | null;
}

/** Statuses where a request can be called off when the server has not said otherwise. */
export function canCancelRequest(status?: string | null): boolean {
    return status === 'accepted' || status === 'scheduled' || status === 'pending' || status === 'started' || status === 'in_progress';
}

/** The provider is already working: cancelling opens a dispute instead of releasing the hold. */
export function isWorkUnderway(status?: string | null): boolean {
    return status === 'started' || status === 'in_progress';
}

type CancelSubject = {
    status?: string | null;
    source?: 'assistance' | 'appointment';
    type?: string | null;
    assistanceType?: string | null;
    cancelConsequence?: CancelConsequence | null;
};

/** Can this request be cancelled? The server's word wins; without it, the status decides. */
export function canCancel(item: CancelSubject): boolean {
    if (item.cancelConsequence) return item.cancelConsequence.allowed;
    return canCancelRequest(item.status);
}

/** The cancellation ends in a dispute (the provider is working, or the server says so). */
export function cancelGoesToDispute(item: CancelSubject): boolean {
    if (item.cancelConsequence) return item.cancelConsequence.outcome === 'dispute';
    return isWorkUnderway(item.status);
}

/**
 * What the red button under a card does: `withdraw` (a technician takes back an offer the owner has not answered: the request stays open for
 * the others), `cancel`, or nothing. A scheduled quote is not an offer of this kind: it is withdrawn from its own screen.
 */
export function cancelAction(item: CancelSubject, isMechanic: boolean): 'cancel' | 'withdraw' | null {
    const offered = item.status === 'offered';
    if (isMechanic && offered && item.source === 'assistance' && (item.assistanceType ?? item.type) !== 'scheduled') return 'withdraw';
    // The owner can call off a request that already has an offer on it (and a scheduled quote keeps the button it always had on the card).
    return canCancel(item) || offered ? 'cancel' : null;
}
