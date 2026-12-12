import { useRouter } from 'expo-router';
import { X } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, Text, TouchableOpacity, View } from 'react-native';
import { MODAL_ORIENTATIONS } from '@/lib/ui/modalOrientations';

/**
 * Statuses where a request can be called off. Cancelling is possible at every step up to the close-out (which has its own confirm / dispute):
 * once the provider has headed out or is working, the hold is kept and a cancellation dispute is opened for support to decide.
 */
export function canCancelRequest(status?: string | null): boolean {
    return status === 'accepted' || status === 'scheduled' || status === 'pending' || status === 'started' || status === 'in_progress';
}

/** The provider is already working: cancelling opens a dispute instead of releasing the hold. */
export function isWorkUnderway(status?: string | null): boolean {
    return status === 'started' || status === 'in_progress';
}

/**
 * "Cancel request" link with the same confirmation the Appointments list uses;
 * confirming continues to the cancel-reason screen, which performs the cancel.
 */
export function CancelRequestLink({ appointmentId, align = 'flex-end', scheduled = false, working = false, open, onClose }: { appointmentId: string; align?: 'flex-end' | 'center'; scheduled?: boolean; working?: boolean; open?: boolean; onClose?: () => void }) {
    const { t } = useTranslation();
    const router = useRouter();
    const [shown, setShown] = useState(false);
    // Controlled (`open`): the caller owns the trigger, so no link is drawn.
    const controlled = open !== undefined;
    const visible = controlled ? open : shown;
    const setVisible = (next: boolean) => { if (controlled) { if (!next) onClose?.(); } else setShown(next); };

    const confirm = () => {
        setVisible(false);
        router.push({ pathname: '/appointments/cancel-reason' as any, params: { id: appointmentId } });
    };

    return (
        <>
            {controlled ? null : <TouchableOpacity
                onPress={() => setVisible(true)}
                hitSlop={8}
                style={{ alignSelf: align, paddingVertical: 6 }}
                accessibilityRole="button"
                testID="cancel-request-link"
            >
                <Text className="font-outfit-bold text-[13px]" style={{ color: '#CF6B6B' }}>{t('appointments.list.card.cancelRequest')}</Text>
            </TouchableOpacity>}

            <Modal supportedOrientations={MODAL_ORIENTATIONS} transparent visible={visible} animationType="fade" onRequestClose={() => setVisible(false)}>
                <View className="flex-1 justify-center items-center bg-black/40 px-6">
                    <View className="bg-white rounded-2xl w-full p-6 items-center shadow-lg">
                        <View className="w-16 h-16 rounded-full border-2 border-[#CF6B6B] items-center justify-center mb-4">
                            <X size={32} color="#CF6B6B" />
                        </View>
                        <Text className="text-xl font-outfit-medium text-blue-900 mb-2">{t('appointments.list.cancelModalTitle')}</Text>
                        <Text className="text-gray-500 text-center font-outfit-regular mb-6">{t('appointments.list.cancelModalMessage')}</Text>
                        {working ? <Text testID="cancel-working-note" className="text-gray-500 text-center font-outfit-regular mb-6 -mt-3" style={{ fontSize: 13 }}>{t('appointments.cancelWorkingNote')}</Text> : null}
                        {scheduled ? <Text className="text-gray-500 text-center font-outfit-regular mb-6 -mt-3" style={{ fontSize: 13 }}>{t('scheduled.cancelNote')}</Text> : null}
                        <View className="w-full" style={{ gap: 8 }}>
                            <TouchableOpacity style={{ minHeight: 52, borderRadius: 14, backgroundColor: '#1D4ED8', alignItems: 'center', justifyContent: 'center' }} onPress={confirm}>
                                <Text className="text-center font-outfit-bold text-white" style={{ fontSize: 16 }}>{t('appointments.list.yesCancel')}</Text>
                            </TouchableOpacity>
                            <TouchableOpacity style={{ minHeight: 52, borderRadius: 14, backgroundColor: '#E6EAF2', alignItems: 'center', justifyContent: 'center' }} onPress={() => setVisible(false)}>
                                <Text className="text-center font-outfit-bold" style={{ fontSize: 16, color: '#4A5470' }}>{t('appointments.list.no')}</Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </Modal>
        </>
    );
}
