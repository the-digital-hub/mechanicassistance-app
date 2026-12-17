import { useRouter } from 'expo-router';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Text, View } from 'react-native';

import { GhostButton, OS, PrimaryButton } from '@/components/on-site/ui';
import { useScopeChange } from '@/components/appointments/useScopeChange';
import { ApiError } from '@/lib/api/types';
import { scopeChangeDAO, scopeChangeIdOf } from '@/lib/dao/ScopeChangeDAO';
import { RETURN_TO_BACK } from '@/lib/payments/cardRequired';
import { TYPE } from '@/lib/ui/type';

const money = (value: number) => value.toFixed(2);
const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

/**
 * Owner side of a price change in the middle of a tow or a locksmith job: shows the current and the new price, what will be held,
 * and how long the owner has to answer (30 minutes). Approve holds the difference; decline keeps the original price.
 * Renders nothing when nothing is pending. Contract: plataforma/cerrajeria-en-la-app-contrato.md (analysis repo, MA-728).
 */
export function ScopeChangeCard({ requestId, enabled, provider }: { requestId: string; enabled: boolean; provider: 'towing' | 'locksmith' }) {
    const { t } = useTranslation();
    const router = useRouter();
    const k = 'appointments.scopeChange';
    const { change, currentTotal, secondsLeft, reload } = useScopeChange(requestId, enabled);
    const [busy, setBusy] = React.useState(false);
    const [error, setError] = React.useState<'payment' | 'generic' | null>(null);
    const [expired, setExpired] = React.useState(false);

    if (!change) {
        return expired ? (
            <View testID="scope-change-expired" style={{ borderRadius: 16, backgroundColor: '#fff', padding: 16 }}>
                <Text className="font-outfit-regular" style={{ ...TYPE.helper, color: OS.muted }}>{t(`${k}.expired`)}</Text>
            </View>
        ) : null;
    }

    const id = scopeChangeIdOf(change);
    const proposed = Number(change.proposedTotal);
    const hasProposed = Number.isFinite(proposed);
    const current = currentTotal;
    const difference = hasProposed && current != null ? Math.max(0, proposed - current) : null;
    const sub = t(`${k}.${provider === 'towing' ? 'subTowing' : 'subLocksmith'}`);

    const answer = async (kind: 'approve' | 'reject') => {
        if (!id) return;
        setBusy(true);
        setError(null);
        try {
            if (kind === 'approve') await scopeChangeDAO.approve(requestId, id);
            else await scopeChangeDAO.reject(requestId, id);
            setExpired(false);
        } catch (e) {
            if (e instanceof ApiError && e.statusCode === 402) setError('payment');
            else if (e instanceof ApiError && e.statusCode === 409) setExpired(true);
            else setError('generic');
        } finally {
            setBusy(false);
            void reload();
        }
    };

    // The card could not cover it: add another one, and come back to this screen to approve again.
    const addCard = () => router.push({ pathname: '/payment-cards' as never, params: { returnTo: RETURN_TO_BACK } });

    return (
        <View testID="scope-change-card" style={{ borderRadius: 16, backgroundColor: '#fff', padding: 16, gap: 10, shadowColor: '#0E2F8A', shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.1, shadowRadius: 12, elevation: 3, borderWidth: 1, borderColor: '#EEF2FA' }}>
            <Text className="font-outfit-bold" style={{ ...TYPE.cardTitle, color: OS.text }}>{t(`${k}.title`)}</Text>
            <Text className="font-outfit-regular" style={{ ...TYPE.helper, color: OS.muted }}>{sub}</Text>
            {change.reason ? (
                <Text className="font-outfit-regular" style={{ ...TYPE.helper, color: OS.text }}>
                    <Text className="font-outfit-semibold">{`${t(`${k}.reasonLabel`)}: `}</Text>{change.reason}
                </Text>
            ) : null}
            <View style={{ gap: 6 }}>
                {current != null ? (
                    <View className="flex-row justify-between">
                        <Text className="font-outfit-regular" style={{ ...TYPE.helper, color: OS.muted }}>{t(`${k}.current`)}</Text>
                        <Text className="font-outfit-semibold" style={{ ...TYPE.helper, color: OS.text }}>{`$${money(current)}`}</Text>
                    </View>
                ) : null}
                {hasProposed ? (
                    <View className="flex-row justify-between">
                        <Text className="font-outfit-regular" style={{ ...TYPE.helper, color: OS.muted }}>{t(`${k}.proposed`)}</Text>
                        <Text className="font-outfit-bold" style={{ ...TYPE.helper, color: OS.blueDark }}>{`$${money(proposed)}`}</Text>
                    </View>
                ) : null}
                {difference != null ? (
                    <View className="flex-row justify-between" style={{ borderTopWidth: 1, borderTopColor: OS.borderSoft, paddingTop: 8 }}>
                        <Text className="font-outfit-bold" style={{ ...TYPE.helper, color: OS.muted }}>{t(`${k}.difference`)}</Text>
                        <Text className="font-outfit-bold" style={{ ...TYPE.helper, color: OS.text }}>{`+$${money(difference)}`}</Text>
                    </View>
                ) : null}
            </View>
            {secondsLeft != null ? <Text className="font-outfit-medium" style={{ ...TYPE.caption, color: OS.muted }} testID="scope-change-timer">{t(`${k}.timeLeft`, { time: clock(secondsLeft) })}</Text> : null}
            {error ? <Text className="font-outfit-medium" style={{ ...TYPE.caption, color: OS.red }}>{t(`${k}.${error === 'payment' ? 'paymentFailed' : 'failed'}`)}</Text> : null}
            {busy ? <ActivityIndicator color={OS.blue} /> : (
                <View style={{ gap: 8 }}>
                    <PrimaryButton tone="green" label={difference != null && difference > 0 ? t(`${k}.approve`, { amount: money(difference) }) : t(`${k}.approveNoAmount`)} onPress={() => void answer('approve')} testID="scope-change-approve" />
                    {error === 'payment' ? <GhostButton label={t(`${k}.addCard`)} onPress={addCard} testID="scope-change-add-card" /> : null}
                    <GhostButton label={t(`${k}.decline`)} onPress={() => void answer('reject')} testID="scope-change-decline" />
                </View>
            )}
        </View>
    );
}
