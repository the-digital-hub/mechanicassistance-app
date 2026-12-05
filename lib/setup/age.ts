/** The youngest age to sign up: 16 for a vehicle owner, 18 for a mechanic (payouts and liability need an adult). */
export const OWNER_MIN_AGE = 16;
export const MECHANIC_MIN_AGE = 18;

export const minAgeFor = (role?: string) => (role === 'user' ? OWNER_MIN_AGE : MECHANIC_MIN_AGE);

/** `dob` is "MM/DD/YYYY" (spaces allowed). */
export function isOldEnough(dob: string, minAge: number, now: Date = new Date()): boolean {
    const [m, d, y] = dob.replace(/\s/g, '').split('/').map(Number);
    if (!m || !d || !y) return false;
    const birthday = new Date(y + minAge, m - 1, d);
    return birthday <= new Date(now.getFullYear(), now.getMonth(), now.getDate());
}
