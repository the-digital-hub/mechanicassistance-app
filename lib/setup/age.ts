/**
 * The youngest age to sign up: 18 for everyone until the backend confirms it accepts a younger owner (backlog BI) and the store age
 * questionnaires and terms say so. It was 16 for a vehicle owner (set it back to 16 then); 18 for a mechanic (payouts and liability need an adult).
 */
export const OWNER_MIN_AGE = 18;
export const MECHANIC_MIN_AGE = 18;

export const minAgeFor = (role?: string) => (role === 'user' ? OWNER_MIN_AGE : MECHANIC_MIN_AGE);

/** `dob` is "MM/DD/YYYY" (spaces allowed). */
export function isOldEnough(dob: string, minAge: number, now: Date = new Date()): boolean {
    const [m, d, y] = dob.replace(/\s/g, '').split('/').map(Number);
    if (!m || !d || !y) return false;
    const birthday = new Date(y + minAge, m - 1, d);
    return birthday <= new Date(now.getFullYear(), now.getMonth(), now.getDate());
}
