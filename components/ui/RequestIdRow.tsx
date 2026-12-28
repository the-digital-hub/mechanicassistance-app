import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, Text, TouchableOpacity, View } from 'react-native';

import { CancelRequestLink } from '@/components/appointments/CancelRequestLink';
import { BUTTON_RADIUS } from '@/lib/ui/floatingFooter';
import { refLabel } from '@/lib/refCode';

const MONO = Platform.select({ ios: 'Menlo', default: 'monospace' });

/**
 * The foot of every request card and detail: the request's code in soft grey and, when it applies, "Cancel request" as a soft slate button above it. One rule everywhere, so the code is always in the same place for support and the cancel
 * never moves. The row shows only what applies: no code yet, no code; not cancellable, no cancel.
 *
 * Cancel either calls `onCancel` (the caller confirms) or, with `cancelAppointmentId`, runs the standard
 * confirmation and cancel-reason flow itself.
 */
export function RequestIdRow({ id, refCode, onCancel, cancelAppointmentId, scheduled, working, cancelLabel, style }: {
    id: string;
    refCode?: string | null;
    onCancel?: () => void;
    cancelAppointmentId?: string;
    scheduled?: boolean;
    /** The provider is already working: the confirmation says a dispute will be opened. */
    working?: boolean;
    /** Replaces "Cancel request" (a technician's offer is "withdrawn"). */
    cancelLabel?: string;
    style?: React.ComponentProps<typeof View>['style'];
}) {
    const { t } = useTranslation();
    const [confirming, setConfirming] = useState(false);
    const canCancel = !!onCancel || !!cancelAppointmentId;
    return (
        <View style={[{ gap: 10 }, style]} testID="request-id-row">
            {/* Secondary action, as everywhere: filled soft slate under the primary button, its text in the soft red of what is destructive. */}
            {canCancel ? (
                <TouchableOpacity
                    onPress={() => (cancelAppointmentId ? setConfirming(true) : onCancel?.())}
                    activeOpacity={0.8}
                    accessibilityRole="button"
                    testID="request-cancel"
                    style={{ minHeight: 48, borderRadius: BUTTON_RADIUS, backgroundColor: '#E6EAF2', alignItems: 'center', justifyContent: 'center' }}
                >
                    <Text className="font-outfit-bold" style={{ fontSize: 15, color: '#CF6B6B' }}>{cancelLabel ?? t('appointments.list.card.cancelRequest')}</Text>
                </TouchableOpacity>
            ) : null}
            <Text style={{ fontFamily: MONO, fontSize: 13, letterSpacing: 0.4, color: '#8C96AE', textAlign: canCancel ? 'center' : 'left' }} selectable>{refLabel(refCode, id)}</Text>
            {cancelAppointmentId ? (
                <CancelRequestLink appointmentId={cancelAppointmentId} scheduled={scheduled} working={working} open={confirming} onClose={() => setConfirming(false)} />
            ) : null}
        </View>
    );
}
