import { isFarScheduled } from '@/lib/scheduled/timing';
import { Appointment } from '@/context/AppointmentsContext';
import { TowTruckIcon } from '@/components/icons/TowTruck';
import { CircleDot, ClipboardList, Clock, KeyRound, LucideIcon, ShieldCheck, Video } from 'lucide-react-native';

/** Which state the card renders — collapses the raw statuses the design treats alike. */
export type CardState =
    | 'pending'
    | 'offered'
    | 'waitingQuotes'
    | 'quotesClosed'
    | 'ready'
    | 'enRoute'
    | 'inProgress'
    | 'scheduled'
    | 'awaitingConfirmation'
    | 'disputed'
    | 'completed'
    | 'notCharged'
    | 'canceled';

export function getCardState(appointment: Pick<Appointment, 'status' | 'type' | 'assistanceType' | 'currentStatus' | 'departedAt' | 'date' | 'offersCloseAt'>): CardState {
    const { status } = appointment;
    // A video call is remote: nobody is "en route" to it.
    if (status === 'accepted' && (appointment.assistanceType ?? appointment.type) === 'videocall') return 'scheduled';
    switch (status) {
        case 'pending':
            // A scheduled request is not "waiting for a technician" (that is the immediate one): it waits for quotes, until the window to receive them closes.
            if ((appointment.assistanceType ?? appointment.type) === 'scheduled') {
                const end = appointment.offersCloseAt ? Date.parse(appointment.offersCloseAt) : NaN;
                return Number.isFinite(end) && end <= Date.now() ? 'quotesClosed' : 'waitingQuotes';
            }
            return 'pending';
        case 'offered':
            return 'offered';
        case 'accepted':
            // Accepted is not "en route": the mechanic is only on the way once they tap "Head out".
            // A scheduled service days away is not "ready" or "en route": it is simply scheduled.
            if (isFarScheduled(appointment)) return 'scheduled';
            return appointment.departedAt ? 'enRoute' : 'ready';
        case 'started':
        case 'in_progress':
            // Checked in (or the call is under way): no longer "on the way". The backend moves the appointment here at check-in.
            return 'inProgress';
        case 'awaiting_confirmation':
            return 'awaitingConfirmation';
        case 'disputed':
            return 'disputed';
        case 'completed':
            // Video call support ruled "not resolved": the payment was released.
            return appointment.currentStatus === 'not_resolved' ? 'notCharged' : 'completed';
        case 'canceled':
        case 'cancelled':
            return 'canceled';
        default:
            return 'scheduled';
    }
}

export function isPastState(state: CardState): boolean {
    return state === 'completed' || state === 'notCharged' || state === 'canceled';
}

/** Status banner colours (bg / small label / state / hint) per state. */
export const BANNER_COLORS: Record<CardState, { bg: string; label: string; title: string; hint: string }> = {
    // "Waiting for a technician" and "Waiting for quotes" are the same kind of wait: one colour for both.
    pending: { bg: '#E9F1FF', label: '#6B8BD6', title: '#1E56E3', hint: '#3B6FE8' },
    offered: { bg: '#E9F1FF', label: '#6B8BD6', title: '#1E56E3', hint: '#3B6FE8' },
    waitingQuotes: { bg: '#E9F1FF', label: '#6B8BD6', title: '#1E56E3', hint: '#3B6FE8' },
    quotesClosed: { bg: '#FFF4E8', label: '#F59E0B', title: '#EA580C', hint: '#FB923C' },
    ready: { bg: '#FFF4E8', label: '#F59E0B', title: '#EA580C', hint: '#FB923C' },
    enRoute: { bg: '#E7F6EE', label: '#6BAF8A', title: '#15803D', hint: '#22A35A' },
    inProgress: { bg: '#E9F1FF', label: '#6B8BD6', title: '#1E56E3', hint: '#3B6FE8' },
    scheduled: { bg: '#E9F1FF', label: '#6B8BD6', title: '#1E56E3', hint: '#3B6FE8' },
    awaitingConfirmation: { bg: '#FFF4E8', label: '#F59E0B', title: '#EA580C', hint: '#FB923C' },
    disputed: { bg: '#FBEDED', label: '#E58A8A', title: '#C53030', hint: '#CF6B6B' },
    completed: { bg: '#E7F6EE', label: '#6BAF8A', title: '#15803D', hint: '#22A35A' },
    notCharged: { bg: '#EEF0F4', label: '#9CA3AF', title: '#4B5563', hint: '#9CA3AF' },
    canceled: { bg: '#FBEAEA', label: '#E2A0A0', title: '#C25B5B', hint: '#D98585' },
};

/** Type bar: one blue for active jobs, slate once the job is over. */
export const TYPE_BAR_ACTIVE = '#2B4FD8';
export const TYPE_BAR_PAST = '#525E78';

export function getTypeBar(appointment: Appointment): { icon: LucideIcon; labelKey: string } {
    if (appointment.assistanceType === 'witness' || appointment.type === 'witness') {
        return { icon: ShieldCheck, labelKey: 'appointments.list.card.type.witness' };
    }
    if (appointment.assistanceType === 'towing' || appointment.type === 'towing') {
        return { icon: TowTruckIcon, labelKey: 'appointments.list.card.type.towing' };
    }
    if (appointment.assistanceType === 'locksmith' || appointment.type === 'locksmith') {
        return { icon: KeyRound, labelKey: 'appointments.list.card.type.locksmith' };
    }
    if (appointment.assistanceType === 'tires' || appointment.type === 'tires') {
        return { icon: CircleDot, labelKey: 'appointments.list.card.type.tires' };
    }
    switch (appointment.type) {
        case 'immediate':
            return { icon: Clock, labelKey: 'appointments.list.card.type.immediate' };
        case 'videocall':
            return { icon: Video, labelKey: 'appointments.list.card.type.videocall' };
        default:
            return { icon: ClipboardList, labelKey: 'appointments.list.card.type.scheduled' };
    }
}

/**
 * The text key of a card state for the person reading it. Most states read the same for both; "awaiting confirmation" does not: the
 * technician is waiting for the customer, the owner is the one who has to confirm.
 */
export function stateTextKey(state: CardState, isMechanic: boolean): string {
    if (state === 'awaitingConfirmation') return isMechanic ? 'awaitingConfirmationMechanic' : 'awaitingConfirmationOwner';
    // Before heading out, the technician's news is that the owner accepted the offer.
    if (state === 'ready' && isMechanic) return 'readyMechanic';
    return state;
}
