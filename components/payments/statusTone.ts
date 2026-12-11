/** The colour of a payment's status word: what happened to the money, readable before the number is. */
export function paymentStatusColor(status: string): string {
    switch (status) {
        case 'captured': return '#15803D';
        case 'failed': return '#CF6B6B';
        case 'held':
        case 'pending': return '#B45309';
        case 'refunded':
        case 'partially_refunded': return '#1E56E3';
        default: return '#6B7490';
    }
}

/** The amount of a row: the figure people scan for, so it is the biggest thing on it. */
export const AMOUNT_STYLE = { fontSize: 18, lineHeight: 24, letterSpacing: -0.3 } as const;
/** Date and reference under the title: quiet, in that order. */
export const DATE_COLOR = '#6B7490';
export const REF_COLOR = '#9AA3B8';
