/**
 * "Ford Mustang (2024)" → "2024 Ford Mustang": in the U.S. a vehicle is written year, make, model. Jobs saved before
 * that rule carry the year last, between parentheses; text already in the right order is left as it is.
 */
export function yearFirst(car: string | null | undefined): string {
    const text = (car ?? '').trim();
    const match = text.match(/^(.*?)\s*\((\d{4})\)\s*$/);
    return match && match[1] ? `${match[2]} ${match[1]}` : text;
}

/** Every `car` text in a response, turned around by `yearFirst` (the one place old jobs are brought to the new order). */
export function yearFirstInCars<T>(value: T): T {
    if (Array.isArray(value)) return value.map(yearFirstInCars) as unknown as T;
    if (value && typeof value === 'object') {
        const out: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
            out[k] = k === 'car' && typeof v === 'string' ? yearFirst(v) : yearFirstInCars(v);
        }
        return out as T;
    }
    return value;
}
