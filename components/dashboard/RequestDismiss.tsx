import { X } from 'lucide-react-native';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Text, TouchableOpacity, View } from 'react-native';

/** The small X at the top right of a request card: hides it for now (it comes back when the app is opened again). */
export function DismissRequestButton({ onPress }: { onPress: () => void }) {
    const { t } = useTranslation();
    return (
        <TouchableOpacity
            onPress={onPress}
            hitSlop={10}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel={t('dashboard.mechanic.hideRequest')}
            className="items-center justify-center"
            style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: 'rgba(11,21,48,0.07)', alignSelf: 'flex-start', marginLeft: 8 }}
            testID="request-dismiss"
        >
            <X size={17} color="#6B7490" />
        </TouchableOpacity>
    );
}

/** "2 hidden requests · Show": the way back for what was hidden, without having to reopen the app. */
export function HiddenRequestsRow({ count, onShow }: { count: number; onShow: () => void }) {
    const { t } = useTranslation();
    if (count <= 0) return null;
    return (
        <View className="flex-row items-center justify-center" style={{ gap: 10, marginTop: 14, marginBottom: 4 }} testID="hidden-requests">
            <Text className="font-outfit-regular" style={{ fontSize: 14, lineHeight: 20, color: '#6B7490' }}>{t('dashboard.mechanic.hiddenRequests', { count })}</Text>
            <TouchableOpacity onPress={onShow} activeOpacity={0.8} hitSlop={8} accessibilityRole="button" className="justify-center" style={{ minHeight: 32, paddingHorizontal: 14, borderRadius: 100, backgroundColor: '#EAF1FF' }} testID="hidden-requests-show">
                <Text className="font-outfit-bold" style={{ fontSize: 14, color: '#1E56E3' }}>{t('dashboard.mechanic.showHiddenRequests')}</Text>
            </TouchableOpacity>
        </View>
    );
}
