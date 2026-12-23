import { Check, Lock, MapPin, User } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { REVEAL_HOURS_BEFORE, revealCountdown } from '@/lib/scheduled/reveal';
import { formatZonedDateTime } from '@/lib/video/videoCallTime';

const BLUE = '#1E56E3';
const BLUE_SOFT = '#EAF1FF';
const INK = '#0B1530';
const MUTED = '#4A5470';

/** The time left until the address and the client open, as one line ("3 d 22 h"). */
export function useRevealLeft(opensAt: Date | null): string {
    const { t } = useTranslation();
    const c = revealCountdown(opensAt);
    return c ? t(`scheduledProvider.reveal.${c.key}`, { d: c.d, h: c.h, m: c.m }) : '';
}

/** What is hidden, as two small locked chips. */
function HiddenChips() {
    const { t } = useTranslation();
    return (
        <View className="flex-row" style={{ gap: 8 }}>
            {([['hiddenAddress', MapPin], ['hiddenClient', User]] as const).map(([key, Icon]) => (
                <View key={key} className="flex-row items-center" style={{ gap: 6, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: BLUE_SOFT }}>
                    <Icon size={15} color={BLUE} />
                    <Text className="font-outfit-bold" style={{ fontSize: 14, color: BLUE }}>{t(`scheduledProvider.reveal.${key}`)}</Text>
                    <Lock size={13} color={BLUE} />
                </View>
            ))}
        </View>
    );
}

function Step({ icon: Icon, title, sub, done, last }: { icon: typeof Check; title: string; sub?: string; done?: boolean; last?: boolean }) {
    return (
        <View className="flex-row" style={{ gap: 14 }}>
            <View className="items-center" style={{ width: 40 }}>
                <View className="items-center justify-center" style={{ width: 40, height: 40, borderRadius: 14, backgroundColor: done ? '#E6F7EF' : BLUE_SOFT }}>
                    <Icon size={20} color={done ? '#0F8A55' : BLUE} strokeWidth={done ? 3 : 2} />
                </View>
                {!last ? <View style={{ flex: 1, width: 2, marginVertical: 4, borderRadius: 1, backgroundColor: '#D5DCEB', minHeight: 14 }} /> : null}
            </View>
            <View className="flex-1" style={{ paddingBottom: last ? 0 : 14, paddingTop: 1 }}>
                <Text className="font-outfit-bold" style={{ fontSize: 16, lineHeight: 21, color: INK }}>{title}</Text>
                {sub ? <Text className="font-outfit-medium" style={{ fontSize: 15, lineHeight: 21, color: MUTED, marginTop: 1 }}>{sub}</Text> : null}
            </View>
        </View>
    );
}

/**
 * Where the address or the client would be, while a scheduled job is still too far away for the technician to see them: how long is
 * left, what is locked, and the three moments in order (confirmed, details unlock, the appointment).
 */
/** The countdown itself lives in the status card above; this one says what is locked and the order of things. */
export function RevealNotice({ opensAt }: { opensAt: Date | null }) {
    const { t, i18n } = useTranslation();
    return (
        <View className="bg-white" style={{ borderRadius: 20, padding: 18, gap: 16, borderWidth: 1, borderColor: '#EEF2FA' }} testID="details-locked">
            <View className="flex-row items-center" style={{ gap: 14 }}>
                <View className="items-center justify-center" style={{ width: 48, height: 48, borderRadius: 16, backgroundColor: BLUE_SOFT }}>
                    <Lock size={24} color={BLUE} />
                </View>
                <View className="flex-1" style={{ gap: 2 }}>
                    <Text className="font-outfit-bold" style={{ fontSize: 18, lineHeight: 23, color: INK }}>{t('scheduledProvider.reveal.lockedTitle')}</Text>
                    <Text className="font-outfit-medium" style={{ fontSize: 15, lineHeight: 21, color: MUTED }}>{t('scheduledProvider.reveal.lockedSub', { hours: REVEAL_HOURS_BEFORE })}</Text>
                </View>
            </View>

            <HiddenChips />

            <View>
                <Step icon={Check} done title={t('scheduledProvider.reveal.stepConfirmed')} sub={t('scheduledProvider.reveal.stepConfirmedSub')} />
                <Step icon={Lock} title={t('scheduledProvider.reveal.stepOpens')} sub={opensAt ? formatZonedDateTime(opensAt, i18n.language) : undefined} last />
            </View>
        </View>
    );
}

