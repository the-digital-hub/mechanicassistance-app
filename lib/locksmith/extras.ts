import type { Part, PartsOrder } from '@/components/on-site/screens-execution';

/**
 * What a locksmith can add on site once the job is under way (a new key, a key programmed, a lock replaced), priced item by item. The owner
 * approves and pays it on the platform through the same request as the technician's parts, with no store: `kind: 'extras'`.
 */

/** The items a locksmith adds most, offered as one tap. Their words come from `appointments.onSite.locksmith.extras.suggestions.<id>`. */
export const EXTRA_SUGGESTIONS = ['newKey', 'spareKey', 'fob', 'rekey', 'lock'] as const;
export type ExtraSuggestion = (typeof EXTRA_SUGGESTIONS)[number];

/** The most items a single request can carry (the backend's limit for a parts request). */
export const MAX_EXTRA_ITEMS = 20;

export interface ExtraItem {
    id: string;
    label: string;
    /** What the locksmith typed: digits and one dot. */
    price: string;
}

/** The price as a number, or null while there is none (or it is not above zero). */
export function extraPrice(text: string): number | null {
    const cleaned = text.replace(/[^0-9.]/g, '');
    const value = Number(cleaned);
    return cleaned !== '' && Number.isFinite(value) && value > 0 ? Math.round(value * 100) / 100 : null;
}

/** What the owner is asked to pay, to the cent. */
export function extrasTotal(items: ExtraItem[]): number {
    return Math.round(items.reduce((sum, item) => sum + (extraPrice(item.price) ?? 0), 0) * 100) / 100;
}

/** What still keeps the list from being sent: no item, an item with no name, or one with no price. Null when it can go. */
export function extrasBlocker(items: ExtraItem[]): 'needItem' | 'needName' | 'needPrice' | null {
    if (items.length === 0) return 'needItem';
    if (items.some((item) => !item.label.trim())) return 'needName';
    if (items.some((item) => extraPrice(item.price) === null)) return 'needPrice';
    return null;
}

/** The items as the backend takes them (`parts`): a name and a price above zero. */
export function extrasPayload(items: ExtraItem[]): { label: string; price: number }[] {
    return items.map((item) => ({ label: item.label.trim(), price: extraPrice(item.price) ?? 0 }));
}

/** No store: nothing is bought anywhere for extras. The close-out screens read the items and the total, never this. */
const NO_STORE: PartsOrder['store'] = { name: '', address: '', latitude: 0, longitude: 0, etaMinutes: 0, distanceMiles: 0 };

/** The approved extras as the order the rest of the visit already knows (its total and its lines go on the close-out). */
export function extrasOrder(items: { label: string; price: number }[]): PartsOrder {
    const parts: Part[] = items.map((item, i) => ({ id: `extra-${i}`, label: item.label, price: item.price, checked: true }));
    return { partsTotal: Math.round(items.reduce((sum, item) => sum + item.price, 0) * 100) / 100, parts, store: NO_STORE };
}
