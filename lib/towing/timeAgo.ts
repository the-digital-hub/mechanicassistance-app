import type { TFunction } from 'i18next';

/** "3 min ago" for a request's date; the same words the technician's feed uses. A missing or unreadable date reads as just now. */
export function timeAgo(raw: string | undefined, t: TFunction, now: number = Date.now()): string {
    if (!raw) return t('dashboard.timeAgo.justNow');
    const then = new Date(raw).getTime();
    if (Number.isNaN(then)) return t('dashboard.timeAgo.justNow');
    const mins = Math.floor((now - then) / 60000);
    if (mins < 1) return t('dashboard.timeAgo.justNow');
    if (mins < 60) return t('dashboard.timeAgo.minutes', { count: mins });
    const hours = Math.floor(mins / 60);
    if (hours < 24) return t('dashboard.timeAgo.hours', { count: hours });
    return t('dashboard.timeAgo.days', { count: Math.floor(hours / 24) });
}

/** The greeting key for the hour of the day, resolved with `t()` at the call site. */
export function greetingKey(hour: number = new Date().getHours()): string {
    if (hour >= 5 && hour < 12) return 'dashboard.greeting.morning';
    if (hour >= 12 && hour < 18) return 'dashboard.greeting.afternoon';
    return 'dashboard.greeting.night';
}
