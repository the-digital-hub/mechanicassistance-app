import { KeyboardAwareScrollView } from '@/components/ui/KeyboardAwareScrollView';
import { supportDAO, type ReportCategory } from '@/lib/dao/SupportDAO';
import { openReport, SUPPORT_EMAIL } from '@/lib/support/report';
import { appAlert } from '@/lib/ui/appAlert';
import { BUTTON_RADIUS, FLOATING_CTA, FLOATING_FOOTER } from '@/lib/ui/floatingFooter';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Text, TextInput, TouchableOpacity, View } from 'react-native';

const CATEGORIES: ReportCategory[] = ['abusive', 'review', 'unsafe', 'other'];
const MIN_LENGTH = 10;

/** Guideline 1.2: report abusive messages, fake reviews or unsafe behaviour, from the Help Center or from a conversation. */
export default function ReportScreen() {
    const { t } = useTranslation();
    const router = useRouter();
    const { ref, who } = useLocalSearchParams<{ ref?: string; who?: string }>();
    const [category, setCategory] = useState<ReportCategory | null>(ref ? 'abusive' : null);
    const [description, setDescription] = useState('');
    const [sending, setSending] = useState(false);

    const canSend = !!category && description.trim().length >= MIN_LENGTH && !sending;

    const done = () => {
        appAlert(t('report.sentTitle'), t('report.sentMessage'), [{ text: t('report.ok'), onPress: () => router.back() }], { tone: 'success' });
    };

    const send = async () => {
        if (!category || !canSend) return;
        setSending(true);
        const text = description.trim();
        try {
            await supportDAO.send({ category, description: text, ...(ref ? { reference: String(ref) } : {}) });
            done();
        } catch (error) {
            if (supportDAO.isMissing(error)) {
                // The server cannot receive it yet: the same report goes out by email, already written.
                const body = `${t(`report.categories.${category}`)}\n\n${text}${ref ? `\n\n---\n${t('report.referenceLine', { ref, who: who || '-' })}` : ''}`;
                const opened = await openReport(t('report.subjectGeneral'), body);
                if (!opened) appAlert(t('report.noMailTitle'), t('report.noMailMessage', { email: SUPPORT_EMAIL }), undefined, { tone: 'info' });
            } else {
                appAlert(t('report.failedTitle'), t('report.failedMessage'), undefined, { tone: 'danger' });
            }
        } finally {
            setSending(false);
        }
    };

    return (
        <View style={{ flex: 1, backgroundColor: '#F6F8FC' }}>
            <KeyboardAwareScrollView contentContainerStyle={{ paddingHorizontal: 24, paddingTop: 24, paddingBottom: 40 }}>
                <View className="flex-row items-center gap-1.5 mb-4 px-2.5 py-1 rounded-full" style={{ backgroundColor: '#FDE8E8', alignSelf: 'flex-start' }}>
                    <View className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: '#D92D20' }} />
                    <Text className="font-outfit-semibold text-xs tracking-widest" style={{ color: '#B42318' }}>{t('report.badge')}</Text>
                </View>
                <Text className="text-gray-900 font-outfit-medium text-3xl mb-3">{t('report.formTitle')}</Text>
                <Text className="text-gray-500 font-outfit-regular text-base mb-6">{t('report.formSubtitle')}</Text>

                <Text className="font-outfit-semibold text-gray-900 mb-3" style={{ fontSize: 16 }}>{t('report.whatHappened')}</Text>
                <View className="flex-row flex-wrap" style={{ gap: 8, marginBottom: 24 }}>
                    {CATEGORIES.map((c) => {
                        const on = c === category;
                        return (
                            <TouchableOpacity
                                key={c}
                                onPress={() => setCategory(c)}
                                activeOpacity={0.8}
                                accessibilityRole="button"
                                accessibilityState={{ selected: on }}
                                testID={`report-category-${c}`}
                                style={{ paddingVertical: 10, paddingHorizontal: 16, borderRadius: 999, backgroundColor: on ? '#0047AB' : '#FFFFFF', borderWidth: 1, borderColor: on ? '#0047AB' : '#E2E8F0' }}
                            >
                                <Text className="font-outfit-medium" style={{ fontSize: 15, color: on ? '#FFFFFF' : '#374151' }}>{t(`report.categories.${c}`)}</Text>
                            </TouchableOpacity>
                        );
                    })}
                </View>

                <Text className="font-outfit-semibold text-gray-900 mb-3" style={{ fontSize: 16 }}>{t('report.details')}</Text>
                <TextInput
                    value={description}
                    onChangeText={setDescription}
                    placeholder={t('report.detailsPlaceholder')}
                    placeholderTextColor="#9CA3AF"
                    multiline
                    maxLength={2000}
                    textAlignVertical="top"
                    testID="report-description"
                    className="font-outfit-regular"
                    style={{ minHeight: 150, backgroundColor: '#FFFFFF', borderRadius: 14, padding: 16, fontSize: 16, color: '#111827', borderWidth: 1, borderColor: '#E2E8F0' }}
                />
                {ref ? (
                    <Text className="font-outfit-regular text-[#6B7490] mt-2" style={{ fontSize: 13 }}>{t('report.referenceLine', { ref, who: who || '-' })}</Text>
                ) : null}
            </KeyboardAwareScrollView>

            <View style={FLOATING_FOOTER}>
                <TouchableOpacity onPress={send} disabled={!canSend} activeOpacity={0.85} style={[FLOATING_CTA, { opacity: canSend ? 1 : 0.5 }]} testID="report-send">
                    <LinearGradient colors={['#2B66F8', '#081E72']} start={{ x: 0, y: 1 }} end={{ x: 1, y: 0 }} style={{ borderRadius: BUTTON_RADIUS, paddingVertical: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>
                        {sending ? <ActivityIndicator color="white" style={{ marginRight: 10 }} /> : null}
                        <Text className="text-white font-outfit-bold text-lg">{t('report.sendReport')}</Text>
                    </LinearGradient>
                </TouchableOpacity>
            </View>
        </View>
    );
}
