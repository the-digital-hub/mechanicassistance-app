import type { MechanicStatus } from '@/lib/dao/interfaces';

/** The dot of each availability status, wherever it is listed (header chip, profile, dashboard sheet). */
export function mechanicStatusColor(status: MechanicStatus): string {
    if (status === 'available') return '#10B981';
    if (status === 'busy') return '#F97316';
    return '#9CA3AF';
}

/** The chip of the current status: background, text and dot. Anything unknown reads as available. */
export function mechanicStatusChip(status: MechanicStatus): { bgColor: string; textColor: string; dotColor: string } {
    switch (status) {
        case 'busy':
            return { bgColor: '#FEF3C7', textColor: '#111827', dotColor: '#F97316' };
        case 'offline':
            return { bgColor: '#F3F4F6', textColor: '#6B7280', dotColor: '#9CA3AF' };
        default:
            return { bgColor: '#ECFDF5', textColor: '#111827', dotColor: '#10B981' };
    }
}
