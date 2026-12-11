import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { PartCandidate, partsLookupAvailable, partsSearchDAO } from '@/lib/dao/PartsSearchDAO';
import { OS } from './ui';

const FIT = {
    confirmed: { icon: 'checkmark-circle' as const, color: OS.greenDark, bg: OS.greenSoft },
    likely: { icon: 'help-circle' as const, color: OS.blue, bg: OS.blueSoft },
    unknown: { icon: 'alert-circle' as const, color: OS.muted, bg: '#EEF1F6' },
};

/**
 * The part number and price of one part. When the lookup is available, the part-number field carries a magnifier at its right (also once
 * it is filled, to search again): it asks for the numbers that fit this vehicle and lists the candidates under the row. The technician
 * taps "Use" on one (it fills the part number and, if empty, the price, and the list closes): nothing is filled in on its own.
 */
const PAGE_SIZE = 5;

export function PartNumberRow({ vin, part, sku, price, onSkuChange, onPriceChange, onUse }: {
    vin?: string | null;
    part: string;
    sku: string;
    price: number | null;
    onSkuChange: (v: string) => void;
    onPriceChange: (v: string) => void;
    onUse: (c: PartCandidate) => void;
}) {
    const { t } = useTranslation();
    const k = 'appointments.onSite.buyParts';
    const f = `${k}.finder`;
    const [state, setState] = React.useState<'idle' | 'loading' | 'done' | 'error'>('idle');
    const [candidates, setCandidates] = React.useState<PartCandidate[]>([]);
    // Up to 10 candidates, five at a time.
    const [page, setPage] = React.useState(0);
    const pages = Math.ceil(candidates.length / PAGE_SIZE);
    const visible = candidates.slice(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE);
    // The number taken from a candidate: while the field still holds it, the search is done and the magnifier is off.
    const [picked, setPicked] = React.useState<string | null>(null);
    const done = picked !== null && sku === picked;
    const canFind = !!vin && partsLookupAvailable;
    // The price as typed, so it can show "89.50" once the field is left (the number itself has no trailing zeros).
    const fixed = (n: number | null) => (n != null ? n.toFixed(2) : '');
    const [priceText, setPriceText] = React.useState(() => fixed(price));
    const [priceFocused, setPriceFocused] = React.useState(false);
    React.useEffect(() => {
        if (!priceFocused) setPriceText(fixed(price));
    }, [price, priceFocused]);

    const find = async () => {
        if (!vin || state === 'loading') return;
        setState('loading');
        try {
            const res = await partsSearchDAO.search({ vin, part });
            setCandidates(res.candidates.slice(0, 10));
            setPage(0);
            setState('done');
        } catch {
            setState('error');
        }
    };

    return (
        <View style={{ gap: 8 }}>
            <View className="flex-row" style={{ gap: 10 }}>
                <View className="flex-1 flex-row items-center" style={{ minHeight: 48, borderRadius: 12, backgroundColor: OS.page }}>
                    <TextInput
                        value={sku}
                        onChangeText={onSkuChange}
                        placeholder={t(`${k}.skuPh`)}
                        placeholderTextColor={OS.mutedLight}
                        autoCapitalize="characters"
                        autoCorrect={false}
                        accessibilityLabel={t(`${k}.skuLabel`, { part })}
                        className="flex-1 font-outfit-medium text-[13px] px-3"
                        style={{ minHeight: 48, color: OS.text }}
                    />
                    {canFind ? (
                        <TouchableOpacity onPress={() => void find()} disabled={state === 'loading' || done} hitSlop={6} accessibilityRole="button" accessibilityLabel={t(`${f}.find`)} className="items-center justify-center" style={{ width: 40, height: 40, marginRight: 4, borderRadius: 10, backgroundColor: done ? 'transparent' : OS.blueSoft, opacity: done ? 0.45 : 1 }} testID="find-sku">
                            {state === 'loading' ? <ActivityIndicator size="small" color={OS.blue} /> : <Ionicons name="search" size={18} color={done ? OS.mutedLight : OS.blue} />}
                        </TouchableOpacity>
                    ) : null}
                </View>
                <View className="flex-row items-center px-3" style={{ minHeight: 48, borderRadius: 12, backgroundColor: OS.page }}>
                    <Text className="font-outfit-bold text-base" style={{ color: OS.mutedLight }}>$</Text>
                    <TextInput
                        value={priceText}
                        onChangeText={(v) => { setPriceText(v); onPriceChange(v); }}
                        onFocus={() => setPriceFocused(true)}
                        onBlur={() => setPriceFocused(false)}
                        placeholder="0"
                        placeholderTextColor={OS.mutedLight}
                        keyboardType="decimal-pad"
                        accessibilityLabel={t(`${k}.priceLabel`, { part })}
                        className="font-outfit-bold text-base py-2 text-right"
                        style={{ width: 84, color: OS.blueDark }}
                    />
                </View>
            </View>
            {state === 'error' ? <Text className="font-outfit-regular" style={{ fontSize: 13, color: OS.muted }} testID="find-sku-error">{t(`${f}.error`)}</Text> : null}
            {state === 'done' && candidates.length === 0 ? <Text className="font-outfit-regular" style={{ fontSize: 13, color: OS.muted }} testID="find-sku-empty">{t(`${f}.none`)}</Text> : null}
            {state === 'done' && candidates.length > 0 ? (
                <View style={{ gap: 8 }}>
                    {visible.map((c, i) => {
                        const fit = FIT[c.fitment];
                        return (
                            <View key={`${c.partNumber ?? 'x'}-${i}`} className="flex-row items-center" style={{ gap: 10, padding: 10, borderRadius: 12, backgroundColor: OS.page }} testID={`sku-candidate-${i}`}>
                                <View className="flex-1" style={{ gap: 2 }}>
                                    <Text className="font-outfit-bold" style={{ fontSize: 14, color: OS.text }}>{[c.brand, c.partNumber ? `#${c.partNumber}` : t(`${f}.noNumber`)].filter(Boolean).join(' · ')}</Text>
                                    <Text className="font-outfit-regular" style={{ fontSize: 13, color: OS.muted }} numberOfLines={2}>{[c.title, c.seller].filter(Boolean).join(' · ')}</Text>
                                    <View className="flex-row items-center self-start" style={{ gap: 4, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 100, backgroundColor: fit.bg }}>
                                        <Ionicons name={fit.icon} size={13} color={fit.color} />
                                        <Text className="font-outfit-semibold" style={{ fontSize: 12, color: fit.color }}>{t(`${f}.fit_${c.fitment}`)}</Text>
                                    </View>
                                </View>
                                <View className="items-end" style={{ gap: 6 }}>
                                    {c.price != null ? <Text className="font-outfit-bold" style={{ fontSize: 18, color: OS.blueDark }} testID={`sku-price-${i}`}>{`$${c.price.toFixed(2)}`}</Text> : null}
                                    {c.partNumber ? (
                                        <TouchableOpacity onPress={() => { onUse(c); setPicked(c.partNumber); setCandidates([]); setState('idle'); }} accessibilityRole="button" className="items-center justify-center" style={{ minHeight: 40, paddingHorizontal: 16, borderRadius: 12, backgroundColor: '#E6EAF2' }} testID={`sku-use-${i}`}>
                                            <Text className="font-outfit-bold" style={{ fontSize: 14, color: '#4A5470' }}>{t(`${f}.use`)}</Text>
                                        </TouchableOpacity>
                                    ) : null}
                                </View>
                            </View>
                        );
                    })}
                    {pages > 1 ? (
                        <View className="flex-row items-center justify-between" testID="sku-pager">
                            <TouchableOpacity onPress={() => setPage((n) => n - 1)} disabled={page === 0} accessibilityRole="button" className="items-center justify-center" style={{ minHeight: 40, paddingHorizontal: 16, borderRadius: 12, backgroundColor: '#E6EAF2', opacity: page === 0 ? 0.4 : 1 }} testID="sku-prev">
                                <Text className="font-outfit-bold" style={{ fontSize: 14, color: '#4A5470' }}>{t(`${f}.prev`)}</Text>
                            </TouchableOpacity>
                            <Text className="font-outfit-medium" style={{ fontSize: 13, color: OS.muted }}>{t(`${f}.range`, { from: page * PAGE_SIZE + 1, to: Math.min(candidates.length, (page + 1) * PAGE_SIZE), total: candidates.length })}</Text>
                            <TouchableOpacity onPress={() => setPage((n) => n + 1)} disabled={page >= pages - 1} accessibilityRole="button" className="items-center justify-center" style={{ minHeight: 40, paddingHorizontal: 16, borderRadius: 12, backgroundColor: '#E6EAF2', opacity: page >= pages - 1 ? 0.4 : 1 }} testID="sku-next">
                                <Text className="font-outfit-bold" style={{ fontSize: 14, color: '#4A5470' }}>{t(`${f}.next`)}</Text>
                            </TouchableOpacity>
                        </View>
                    ) : null}
                    <Text className="font-outfit-regular" style={{ fontSize: 13, lineHeight: 18, color: OS.mutedLight }}>{t(`${f}.check`)}</Text>
                </View>
            ) : null}
        </View>
    );
}
