import { ChevronRight, X } from 'lucide-react-native';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Text, TouchableOpacity } from 'react-native';

/**
 * The corner button of a request card. Normally the small X that hides it for now (it comes back when the app is opened again); on a card that
 * is hidden and shown on purpose, the "Show again" pill that takes it out of the hidden ones (the same two states as the alerts of "Needs your attention").
 */
export function DismissRequestButton({ onPress, restore }: { onPress: () => void; restore?: boolean }) {
    const { t } = useTranslation();
    if (restore) {
        return (
            <TouchableOpacity
                onPress={onPress}
                hitSlop={10}
                activeOpacity={0.8}
                accessibilityRole="button"
                className="items-center justify-center"
                style={{ minHeight: 32, paddingHorizontal: 12, borderRadius: 100, backgroundColor: '#EAF1FF', alignSelf: 'flex-start', marginLeft: 8 }}
                testID="request-restore"
            >
                <Text className="font-outfit-bold" style={{ fontSize: 13, lineHeight: 17, color: '#1E56E3' }}>{t('dashboard.attention.showAgain')}</Text>
            </TouchableOpacity>
        );
    }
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

/** "Hidden 2" at the end of the section's title (and "Hide list" while they are shown): the same pill as in "Needs your attention". */
export function HiddenRequestsPill({ count, open, onToggle }: { count: number; open: boolean; onToggle: () => void }) {
    const { t } = useTranslation();
    if (count <= 0) return null;
    return (
        <TouchableOpacity
            onPress={onToggle}
            hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
            accessibilityRole="button"
            accessibilityState={{ expanded: open }}
            activeOpacity={0.7}
            className="flex-row items-center"
            style={{ gap: 2, minHeight: 36, paddingLeft: 14, paddingRight: 8, borderRadius: 100, backgroundColor: '#EAF1FF' }}
            testID="hidden-requests-pill"
        >
            <Text className="font-outfit-bold" style={{ fontSize: 14, color: '#1E56E3' }}>{t(open ? 'dashboard.attention.hiddenClose' : 'dashboard.attention.hiddenCount', { count })}</Text>
            <ChevronRight size={18} color="#1E56E3" />
        </TouchableOpacity>
    );
}
