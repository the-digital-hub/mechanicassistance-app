const OPEN = ['accepted', 'in_progress'];
const CLOSED = ['completed', 'awaiting_confirmation', 'disputed', 'cancelled'];

/**
 * A video call is live while its state says so, unless the request itself is already closed (finished, cancelled,
 * waiting for confirmation, or it has a `completedAt`): the call state can lag behind and still say "accepted".
 */
export function isVideoCallLive(callStatus: string | undefined, appointment?: { status?: string; completedAt?: string | null }): boolean {
    if (!callStatus || !OPEN.includes(callStatus)) return false;
    if (appointment?.completedAt) return false;
    return !(appointment?.status && CLOSED.includes(appointment.status));
}
