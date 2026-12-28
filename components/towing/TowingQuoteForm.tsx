import { Lock } from 'lucide-react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Text, TouchableOpacity, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Chip, SC, TextField } from '@/components/scheduled/ui';
import { ETA_CHOICES, etaLabel, QUOTE_NOTE_MAX } from '@/lib/towing/quote';
import { TYPE } from '@/lib/ui/type';

/**
 * "Your quote" on a towing request: the total price and when the provider can arrive. The send button opens the usual confirmation; what
 * goes out is decided by the screen. A provider's own request (they are an owner too) cannot be quoted, so it shows a note instead.
 */
export function TowingQuoteForm({ price, onPrice, eta, onEta, etaChoices = ETA_CHOICES, noteEnabled = false, note = '', onNote, canSend, busy, onSend, onDecline, declining, own }: {
    price: string;
    onPrice: (value: string) => void;
    eta: number | null;
    onEta: (minutes: number) => void;
    /** The arrival times offered: the tow provider's by default, the locksmith's shorter ones when it is a locksmith. */
    etaChoices?: readonly number[];
    /** Offers a short note with the quote. Off until the server accepts it (MA-732). */
    noteEnabled?: boolean;
    note?: string;
    onNote?: (value: string) => void;
    canSend: boolean;
    busy: boolean;
    onSend: () => void;
    onDecline: () => void;
    declining: boolean;
    own: boolean;
}) {
    const { t } = useTranslation();

    if (own) {
        return (
            <View className="w-full rounded-xl bg-gray-100 border border-gray-200 flex-row items-center" style={{ padding: 16, gap: 12 }} testID="towing-quote-own">
                <Lock size={18} color="#6B7490" />
                <Text className="font-outfit-semibold flex-1" style={{ ...TYPE.helper, color: '#4A5470' }}>{t('towingDashboard.requests.quote.own')}</Text>
            </View>
        );
    }

    return (
        <View style={{ gap: 16 }} testID="towing-quote-form">
            <View className="bg-white rounded-2xl" style={{ padding: 18, gap: 16, shadowColor: '#0E2F8A', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.08, shadowRadius: 8, elevation: 3 }}>
                <View style={{ gap: 4 }}>
                    <Text className="font-outfit-bold" style={{ fontSize: 20, color: '#0B1530' }}>{t('towingDashboard.requests.quote.title')}</Text>
                    <Text className="font-outfit-regular" style={{ ...TYPE.helper, color: '#6B7490' }}>{t('towingDashboard.requests.quote.sub')}</Text>
                </View>
                <View style={{ gap: 8 }}>
                    <Text className="font-outfit-semibold tracking-widest" style={{ fontSize: 12, color: '#6B7490' }}>{t('towingDashboard.requests.quote.priceLabel')}</Text>
                    <View className="flex-row items-center" style={{ gap: 8 }}>
                        <Text className="font-outfit-bold" style={{ fontSize: 24, color: SC.text }}>$</Text>
                        <TextField
                            value={price}
                            onChangeText={onPrice}
                            keyboardType="decimal-pad"
                            placeholder="0.00"
                            maxLength={9}
                            style={{ flex: 1 }}
                            testID="towing-quote-price"
                            accessibilityLabel={t('towingDashboard.requests.quote.priceLabel')}
                        />
                    </View>
                </View>
                <View style={{ gap: 8 }}>
                    <Text className="font-outfit-semibold tracking-widest" style={{ fontSize: 12, color: '#6B7490' }}>{t('towingDashboard.requests.quote.etaLabel')}</Text>
                    <View className="flex-row flex-wrap" style={{ gap: 8 }}>
                        {etaChoices.map((minutes) => (
                            <Chip key={minutes} on={eta === minutes} onPress={() => onEta(minutes)}>{etaLabel(minutes)}</Chip>
                        ))}
                    </View>
                </View>
                {noteEnabled && onNote ? (
                    <View style={{ gap: 8 }}>
                        <Text className="font-outfit-semibold tracking-widest" style={{ fontSize: 12, color: '#6B7490' }}>{t('towingDashboard.requests.quote.noteLabel')}</Text>
                        <TextField
                            value={note}
                            onChangeText={onNote}
                            multiline
                            maxLength={QUOTE_NOTE_MAX}
                            placeholder={t('towingDashboard.requests.quote.notePlaceholder')}
                            testID="towing-quote-note"
                            accessibilityLabel={t('towingDashboard.requests.quote.noteLabel')}
                        />
                        <Text className="font-outfit-regular self-end" style={{ ...TYPE.caption, color: '#6B7490' }}>{`${note.length}/${QUOTE_NOTE_MAX}`}</Text>
                    </View>
                ) : null}
            </View>
            <TouchableOpacity onPress={onSend} disabled={!canSend || busy || declining} activeOpacity={0.8} accessibilityRole="button" accessibilityState={{ disabled: !canSend }} testID="towing-quote-send">
                {canSend ? (
                    <LinearGradient colors={['#2B66F8', '#081E72']} start={{ x: 0, y: 1 }} end={{ x: 1, y: 0 }} style={{ borderRadius: 14, minHeight: 56, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' }}>
                        <Text className="text-white font-outfit-bold" style={TYPE.button}>{t('towingDashboard.requests.quote.send')}</Text>
                    </LinearGradient>
                ) : (
                    <View className="items-center justify-center" style={{ borderRadius: 14, minHeight: 56, backgroundColor: '#D1D5DB' }}>
                        <Text className="text-white font-outfit-bold" style={TYPE.button}>{t('towingDashboard.requests.quote.send')}</Text>
                    </View>
                )}
            </TouchableOpacity>
            <TouchableOpacity onPress={onDecline} disabled={declining || busy} activeOpacity={0.8} accessibilityRole="button" className="items-center justify-center" style={{ minHeight: 52, borderRadius: 14, backgroundColor: '#E6EAF2', opacity: declining ? 0.6 : 1 }} testID="towing-quote-decline">
                <Text className="font-outfit-bold" style={{ ...TYPE.button, color: '#4A5470' }}>{t('towingDashboard.requests.skip')}</Text>
            </TouchableOpacity>
        </View>
    );
}
