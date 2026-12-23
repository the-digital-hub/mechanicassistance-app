import { useFocusEffect, useRouter } from 'expo-router';
import React from 'react';
import { ActivityIndicator, Modal, Text, View } from 'react-native';

import { useSocket } from '@/context/SocketContext';
import { serviceAmountOf } from '@/lib/customer-total';
import { ApiError } from '@/lib/api/types';
import { PartsRequest, partsRequestDAO } from '@/lib/dao/PartsRequestDAO';
import { RETURN_TO_BACK } from '@/lib/payments/cardRequired';
import { PARTS_APPROVAL_LIVE } from '@/lib/parts';
import { MODAL_ORIENTATIONS } from '@/lib/ui/modalOrientations';
import { GhostButton, OS, PrimaryButton } from '@/components/on-site/ui';

import { useTowTranslation } from './owner/towContext';

/**
 * Owner side of the parts purchase: when the technician asks for approval, shows the parts, the store and the total with Approve
 * (charges the card) and Decline. Renders nothing when there is no pending request or the flag is off.
 * Contract: docs/backend-parts-approval-request.md
 */
export function PartsApprovalCard({ appointmentId, enabled, live: liveOverride }: { appointmentId: string; enabled: boolean; /** Tests only. */ live?: boolean }) {
    const { t } = useTowTranslation();
    const router = useRouter();
    const k = 'appointments.partsApproval';
    const { lastMessage } = useSocket();
    const live = (liveOverride ?? PARTS_APPROVAL_LIVE) && enabled;
    const [request, setRequest] = React.useState<PartsRequest | null>(null);
    const [busy, setBusy] = React.useState(false);
    const [error, setError] = React.useState<'payment' | 'changed' | 'generic' | null>(null);

    const load = React.useCallback(async () => {
        if (!live) return;
        try {
            setRequest(await partsRequestDAO.getCurrent(appointmentId));
        } catch {
            /* keep what is on screen */
        }
    }, [live, appointmentId]);

    useFocusEffect(React.useCallback(() => { void load(); }, [load]));
    React.useEffect(() => {
        if (lastMessage?.type === 'parts_request_update' && lastMessage.payload?.appointmentId === appointmentId) void load();
    }, [lastMessage, appointmentId, load]);

    // The modal pops up once per request; "Later" leaves the card on the screen.
    const [dismissedId, setDismissedId] = React.useState<string | null>(null);

    if (!live || !request || request.status !== 'pending') return null;

    const answer = async (kind: 'approve' | 'reject') => {
        setBusy(true);
        setError(null);
        try {
            setRequest(kind === 'approve' ? await partsRequestDAO.approve(appointmentId, request.id, request.customerTotal?.amount) : await partsRequestDAO.reject(appointmentId, request.id));
        } catch (e) {
            setError(e instanceof ApiError && e.statusCode === 402 ? 'payment' : e instanceof ApiError && e.statusCode === 409 ? 'changed' : 'generic');
            void load();
        } finally {
            setBusy(false);
        }
    };

    // The card was declined: add another one right here. Saving it brings the owner back to this screen to approve again.
    const addCard = () => {
        setDismissedId(request.id);
        router.push({ pathname: '/payment-cards' as never, params: { returnTo: RETURN_TO_BACK } });
    };

    // Extras a locksmith adds on site (a new key, an extra service) have no store: they are asked for with their own words.
    const extras = request.kind === 'extras' || !request.store;
    const title = t(`${k}.${extras ? 'extrasTitle' : 'title'}`);
    const sub = extras ? t(`${k}.extrasSub`) : t(`${k}.sub`, { store: request.store?.name ?? '' });

    // What the owner pays, closed by the price engine (service with the fee inside, plus the tax): that is what is shown and approved.
    // Without it the server still charges what the provider typed, and that is what is shown.
    const ct = request.customerTotal ?? null;
    const priced = !!ct?.amount;
    const shownTotal = priced ? ct.amount : request.total;
    const totalRows = (prefix: string) => (
        <View style={{ borderTopWidth: 1, borderTopColor: OS.borderSoft, paddingTop: 10, gap: 6 }} testID={`${prefix}parts-totals`}>
            {priced ? (
                <>
                    <View className="flex-row justify-between">
                        <Text className="font-outfit-medium text-[13px]" style={{ color: OS.muted }}>{t(`${k}.service`)}</Text>
                        <Text className="font-outfit-semibold text-[14px]" style={{ color: OS.text }}>{`$${serviceAmountOf(ct)}`}</Text>
                    </View>
                    <View className="flex-row justify-between">
                        <Text className="font-outfit-medium text-[13px]" style={{ color: OS.muted }}>{t(`${k}.taxes`)}</Text>
                        <Text className="font-outfit-semibold text-[14px]" style={{ color: OS.text }}>{`$${ct.taxes}`}</Text>
                    </View>
                </>
            ) : null}
            <View className="flex-row justify-between">
                <Text className="font-outfit-bold text-[13px]" style={{ color: OS.muted }}>{t(`${k}.total`)}</Text>
                <Text className="font-outfit-bold text-sm" style={{ color: OS.blueDark }}>{`$${shownTotal}`}</Text>
            </View>
        </View>
    );

    const body = (
        <View testID="parts-approval-card" style={{ borderRadius: 16, backgroundColor: '#fff', padding: 16, gap: 10, shadowColor: '#000', shadowOpacity: 0.06, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 2 }}>
            <Text className="font-outfit-bold text-base" style={{ color: OS.text }}>{title}</Text>
            <Text className="font-outfit-regular text-[13px]" style={{ color: OS.muted }}>{sub}</Text>
            {request.parts.map((p, i) => (
                <View key={`${p.label}-${i}`} className="flex-row items-center" style={{ gap: 12 }}>
                    <View className="flex-1">
                        <Text className="font-outfit-semibold text-[14px]" style={{ color: OS.text }}>{p.label}</Text>
                        {p.partNumber ? <Text className="font-outfit-regular text-[13px]" style={{ color: OS.muted }}>{`#${p.partNumber}`}</Text> : null}
                    </View>
                    {/* With the engine's total the provider's own item prices are not shown: they would not add up to what is charged. */}
                    {priced ? null : <Text className="font-outfit-bold text-[14px]" style={{ color: OS.text }}>{`$${p.price}`}</Text>}
                </View>
            ))}
            {totalRows('')}
            {error ? <Text className="font-outfit-medium text-[13px]" style={{ color: OS.red }}>{t(`${k}.${error === 'payment' ? 'paymentFailed' : error === 'changed' ? 'changed' : 'failed'}`)}</Text> : null}
            {busy ? <ActivityIndicator color={OS.blue} /> : (
                <View style={{ gap: 8 }}>
                    <PrimaryButton tone="green" label={t(`${k}.approve`, { total: shownTotal })} onPress={() => void answer('approve')} testID="parts-approve" />
                    {error === 'payment' ? <GhostButton label={t(`${k}.addCard`)} onPress={addCard} testID="parts-add-card" /> : null}
                    <GhostButton label={t(`${k}.decline`)} onPress={() => void answer('reject')} />
                </View>
            )}
        </View>
    );
    return (
        <>
            {body}
            <Modal supportedOrientations={MODAL_ORIENTATIONS} visible={dismissedId !== request.id} transparent animationType="fade" onRequestClose={() => setDismissedId(request.id)}>
                <View style={{ flex: 1, backgroundColor: 'rgba(15,23,42,0.5)', justifyContent: 'center', padding: 20 }}>
                    <View testID="parts-approval-modal" style={{ borderRadius: 20, backgroundColor: '#fff', padding: 16, gap: 10 }}>
                        <Text className="font-outfit-bold text-lg" style={{ color: OS.text }}>{title}</Text>
                        <Text className="font-outfit-regular text-[13px]" style={{ color: OS.muted }}>{sub}</Text>
                        {request.parts.map((p, i) => (
                            <View key={`m-${p.label}-${i}`} className="flex-row justify-between" style={{ gap: 12 }}>
                                <Text className="flex-1 font-outfit-semibold text-[14px]" style={{ color: OS.text }}>{p.label}</Text>
                                {priced ? null : <Text className="font-outfit-bold text-[14px]" style={{ color: OS.text }}>{`$${p.price}`}</Text>}
                            </View>
                        ))}
                        {totalRows('m-')}
                        {error ? <Text className="font-outfit-medium text-[13px]" style={{ color: OS.red }}>{t(`${k}.${error === 'payment' ? 'paymentFailed' : error === 'changed' ? 'changed' : 'failed'}`)}</Text> : null}
                        {busy ? <ActivityIndicator color={OS.blue} /> : (
                            <View style={{ gap: 8 }}>
                                <PrimaryButton tone="green" label={t(`${k}.approve`, { total: shownTotal })} onPress={() => void answer('approve')} testID="parts-modal-approve" />
                                {error === 'payment' ? <GhostButton label={t(`${k}.addCard`)} onPress={addCard} testID="parts-modal-add-card" /> : null}
                                <GhostButton label={t(`${k}.decline`)} onPress={() => void answer('reject')} />
                                <GhostButton label={t(`${k}.later`)} onPress={() => setDismissedId(request.id)} />
                            </View>
                        )}
                    </View>
                </View>
            </Modal>
        </>
    );
}
