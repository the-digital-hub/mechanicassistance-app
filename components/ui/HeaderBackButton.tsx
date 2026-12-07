import { ChevronLeft } from 'lucide-react-native';
import { TouchableOpacity, View } from 'react-native';
import { useTranslation } from 'react-i18next';

/**
 * The one back arrow every screen header uses: a white circle with the arrow inside, same
 * size, colour and shadow as the wizard headers (e.g. "Select your vehicle"), so going back
 * looks and feels identical in the whole app. `marginLeft` is 16 for native headers; screens
 * that draw their own padded header pass 0.
 */
export function HeaderBackButton({ onPress, testID, marginLeft = 16 }: { onPress: () => void; testID?: string; marginLeft?: number }) {
    const { t } = useTranslation();
    return (
        <TouchableOpacity
            onPress={onPress}
            style={{ marginLeft }}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            accessibilityRole="button"
            accessibilityLabel={t('a11y.back')}
            testID={testID}
        >
            <View
                className="rounded-full justify-center items-center"
                style={{ width: 30, height: 30, backgroundColor: '#FFFFFF', shadowColor: '#0E2F8A', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.1, shadowRadius: 2, elevation: 2 }}
            >
                <ChevronLeft size={16} color="#0047AB" />
            </View>
        </TouchableOpacity>
    );
}
