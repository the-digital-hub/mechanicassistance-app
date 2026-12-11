import { Handshake } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { TYPE } from '@/lib/ui/type';

import { JC } from './JobCard';

/**
 * What MA is and is not in a job: it connects the technician with the shop, and pay and terms are between the two. A soft blue card
 * with a handshake on a white disc, the lead in bold and the rest below it: it closes the board and the opening.
 */
export function JobDisclaimer() {
    const { t } = useTranslation();
    return (
        <View testID="job-disclaimer" className="flex-row" style={{ gap: 14, padding: 16, borderRadius: 18, backgroundColor: JC.soft, borderWidth: 1, borderColor: '#D7E4FF' }}>
            <View className="items-center justify-center" style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: '#FFFFFF', shadowColor: '#0E2F8A', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.1, shadowRadius: 6, elevation: 2 }}>
                <Handshake size={22} color={JC.blue} />
            </View>
            <View className="flex-1" style={{ gap: 3 }}>
                <Text className="font-outfit-bold" style={{ ...TYPE.body, color: JC.text }}>{t('jobs.disclaimerTitle')}</Text>
                <Text className="font-outfit-regular" style={{ ...TYPE.helper, color: JC.muted }}>{t('jobs.disclaimerBody')}</Text>
            </View>
        </View>
    );
}
