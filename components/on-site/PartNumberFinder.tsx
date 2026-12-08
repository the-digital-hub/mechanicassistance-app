import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Text, TouchableOpacity, View } from 'react-native';
import { PartCandidate, partsLookupAvailable, partsSearchDAO } from '@/lib/dao/PartsSearchDAO';
import { OS } from './ui';

const FIT = {
    confirmed: { icon: 'checkmark-circle' as const, color: OS.greenDark, bg: OS.greenSoft },
    likely: { icon: 'help-circle' as const, color: OS.blue, bg: OS.blueSoft },
    unknown: { icon: 'alert-circle' as const, color: OS.muted, bg: '#EEF1F6' },
};

/**
 * "Find part #" under a part: asks for the part numbers that fit this vehicle and lists the candidates. The technician taps "Use" on one
 * (it fills the part number and, if empty, the price): nothing is filled in on its own.
 */
export function PartNumberFinder({ vin, part, onUse }: { vin?: string | null; part: string; onUse: (c: PartCandidate) => void }) {
    const { t } = useTranslation();
    const k = 'appointments.onSite.buyParts.finder';
    const [state, setState] = React.useState<'idle' | 'loading' | 'done' | 'error'>('idle');
    const [candidates, setCandidates] = React.useState<PartCandidate[]>([]);
    if (!vin || !partsLookupAvailable) return null;

    const find = async () => {
        setState('loading');
        try {
            const res = await partsSearchDAO.search({ vin, part });
            setCandidates(res.candidates.slice(0, 5));
            setState('done');
        } catch {
            setState('error');
        }
    };

    return (
        <View style={{ gap: 8 }}>
            <TouchableOpacity onPress={() => void find()} disabled={state === 'loading'} activeOpacity={0.85} accessibilityRole="button" className="flex-row items-center self-start rounded-full" style={{ gap: 6, paddingHorizontal: 12, paddingVertical: 6, backgroundColor: OS.blueSoft }} testID="find-sku">
                {state === 'loading' ? <ActivityIndicator size="small" color={OS.blue} /> : <Ionicons name="search" size={15} color={OS.blue} />}
                <Text className="font-outfit-bold" style={{ fontSize: 14, color: OS.blue }}>{t(state === 'loading' ? `${k}.loading` : state === 'idle' ? `${k}.find` : `${k}.again`)}</Text>
            </TouchableOpacity>
            {state === 'error' ? <Text className="font-outfit-regular" style={{ fontSize: 13, color: OS.muted }} testID="find-sku-error">{t(`${k}.error`)}</Text> : null}
            {state === 'done' && candidates.length === 0 ? <Text className="font-outfit-regular" style={{ fontSize: 13, color: OS.muted }} testID="find-sku-empty">{t(`${k}.none`)}</Text> : null}
            {state === 'done' && candidates.length > 0 ? (
                <View style={{ gap: 8 }}>
                    {candidates.map((c, i) => {
                        const fit = FIT[c.fitment];
                        return (
                            <View key={`${c.partNumber ?? 'x'}-${i}`} className="flex-row items-center" style={{ gap: 10, padding: 10, borderRadius: 12, backgroundColor: OS.page }} testID={`sku-candidate-${i}`}>
                                <View className="flex-1" style={{ gap: 2 }}>
                                    <Text className="font-outfit-bold" style={{ fontSize: 14, color: OS.text }}>{[c.brand, c.partNumber ? `#${c.partNumber}` : t(`${k}.noNumber`)].filter(Boolean).join(' · ')}</Text>
                                    <Text className="font-outfit-regular" style={{ fontSize: 13, color: OS.muted }} numberOfLines={2}>{[c.title, c.price != null ? `$${c.price}` : null, c.seller].filter(Boolean).join(' · ')}</Text>
                                    <View className="flex-row items-center self-start" style={{ gap: 4, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 100, backgroundColor: fit.bg }}>
                                        <Ionicons name={fit.icon} size={13} color={fit.color} />
                                        <Text className="font-outfit-semibold" style={{ fontSize: 12, color: fit.color }}>{t(`${k}.fit_${c.fitment}`)}</Text>
                                    </View>
                                </View>
                                {c.partNumber ? (
                                    <TouchableOpacity onPress={() => { onUse(c); setCandidates([]); setState('idle'); }} accessibilityRole="button" className="items-center justify-center" style={{ minHeight: 40, paddingHorizontal: 16, borderRadius: 12, backgroundColor: '#E6EAF2' }} testID={`sku-use-${i}`}>
                                        <Text className="font-outfit-bold" style={{ fontSize: 14, color: '#4A5470' }}>{t(`${k}.use`)}</Text>
                                    </TouchableOpacity>
                                ) : null}
                            </View>
                        );
                    })}
                    <Text className="font-outfit-regular" style={{ fontSize: 13, lineHeight: 18, color: OS.mutedLight }}>{t(`${k}.check`)}</Text>
                </View>
            ) : null}
        </View>
    );
}
