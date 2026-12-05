import { X } from 'lucide-react-native';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Text, TouchableOpacity } from 'react-native';

/** The small X at the top right of a request card: hides it for now (it comes back when the app is opened again, or with "Show hidden"). */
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

/** "Show hidden 2" at the end of a section's title: one tap and everything hidden is back. Not there while nothing is hidden. */
export function ShowHiddenPill({ count, onPress }: { count: number; onPress: () => void }) {
    const { t } = useTranslation();
    if (count <= 0) return null;
    return (
        <TouchableOpacity
            onPress={onPress}
            hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
            accessibilityRole="button"
            activeOpacity={0.7}
            className="justify-center"
            style={{ minHeight: 36, paddingHorizontal: 14, borderRadius: 100, backgroundColor: '#EAF1FF' }}
            testID="show-hidden-pill"
        >
            <Text className="font-outfit-bold" style={{ fontSize: 14, color: '#1E56E3' }}>{t('dashboard.attention.showHidden', { count })}</Text>
        </TouchableOpacity>
    );
}
