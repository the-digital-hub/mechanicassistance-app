import { Lock } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { REVEAL_HOURS_BEFORE } from '@/lib/scheduled/reveal';
import { formatZonedDateTime } from '@/lib/video/videoCallTime';

/** Where the address or the client would be, while a scheduled job is still too far away for the technician to see them. */
export function RevealNotice({ opensAt }: { opensAt: Date | null }) {
    const { t, i18n } = useTranslation();
    return (
        <View className="bg-white flex-row" style={{ borderRadius: 18, padding: 16, gap: 12, borderWidth: 1, borderColor: '#EEF2FA' }} testID="details-locked">
            <View className="justify-center items-center" style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: '#EAF1FF' }}>
                <Lock size={20} color="#1E56E3" />
            </View>
            <View className="flex-1" style={{ gap: 4 }}>
                <Text className="font-outfit-bold" style={{ fontSize: 16, lineHeight: 21, color: '#0B1530' }}>{t('scheduledProvider.reveal.title')}</Text>
                <Text className="font-outfit-regular" style={{ fontSize: 14, lineHeight: 20, color: '#4A5470' }}>
                    {t('scheduledProvider.reveal.body', { hours: REVEAL_HOURS_BEFORE, when: opensAt ? formatZonedDateTime(opensAt, i18n.language) : '' })}
                </Text>
            </View>
        </View>
    );
}
