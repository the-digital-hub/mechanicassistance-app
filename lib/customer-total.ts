import type { OfferCustomerTotal } from './dao/interfaces';

/**
 * The service line of an offer's total: the provider's price and the platform's
 * fees closed into one figure. The customer never sees the fees apart (MA-727), and
 * the tax is charged on all of it. A backend that still sends the old shape
 * (`baseAmount` + `fees`) is summed here, so the screen reads the same either way.
 */
export function serviceAmountOf(ct: Pick<OfferCustomerTotal, 'serviceAmount' | 'baseAmount' | 'fees'>): string {
    if (typeof ct.serviceAmount === 'string') return ct.serviceAmount;
    const cents = Math.round((Number(ct.baseAmount ?? 0) + Number(ct.fees ?? 0)) * 100);
    return (cents / 100).toFixed(2);
}
