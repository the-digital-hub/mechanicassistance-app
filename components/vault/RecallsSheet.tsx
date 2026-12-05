import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, TouchableOpacity, View } from 'react-native';

import { OwnerSheet } from '@/components/dashboard/OwnerHomeBlocks';
import type { VaultRecall } from '@/lib/dao/VehicleVaultDAO';
import { formatDay } from '@/lib/vault/history';

function Flag({ text, danger }: { text: string; danger?: boolean }) {
    return (
        <View style={{ paddingHorizontal: 10, paddingVertical: 3, borderRadius: 100, backgroundColor: danger ? '#FCE4E4' : '#FFF1D6' }}>
            <Text className="font-outfit-bold" style={{ fontSize: 13, color: danger ? '#A32D2D' : '#8A5200' }}>{text}</Text>
        </View>
    );
}

function Block({ label, text, lines }: { label: string; text?: string | null; lines?: number }) {
    if (!text) return null;
    return (
        <View style={{ marginTop: 8 }}>
            <Text className="font-outfit-bold" style={{ fontSize: 13, color: '#6B7690' }}>{label}</Text>
            <Text className="font-outfit-regular" style={{ fontSize: 14, lineHeight: 20, color: '#0B1530', marginTop: 1 }} numberOfLines={lines}>{text}</Text>
        </View>
    );
}

/** The safety recalls published for the vehicle's make, model and year, read right here. */
export function RecallsSheet({ visible, recalls, onClose, focusId }: { visible: boolean; recalls: VaultRecall[]; onClose: () => void; /** The recall to open expanded (the one tapped in the list), if any. */ focusId?: string | null }) {
    const { t, i18n } = useTranslation();
    const day = (iso?: string | null) => formatDay(iso, i18n.language);
    // The official texts are long: each recall opens on its risk and expands to the full account.
    const [openId, setOpenId] = useState<string | null>(focusId ?? null);
    React.useEffect(() => { if (visible) setOpenId(focusId ?? null); }, [visible, focusId]);
    return (
        <OwnerSheet visible={visible} title={t('vault.recalls.sheetTitle')} subtitle={t('vault.recalls.body')} onClose={onClose} scrollBody>
            <View style={{ gap: 10 }}>
                {recalls.map((r, idx) => {
                    const id = r.campaignNumber ?? String(idx);
                    const open = openId === id;
                    return (
                    <TouchableOpacity key={id} onPress={() => setOpenId(open ? null : id)} activeOpacity={0.8} accessibilityRole="button" accessibilityState={{ expanded: open }} style={{ borderRadius: 16, borderWidth: 1, borderColor: '#E3E8F2', backgroundColor: '#FFFFFF', padding: 14 }}>
                        {(r.parkIt || r.parkOutside || r.overTheAirUpdate) ? (
                            <View className="flex-row flex-wrap" style={{ gap: 6, marginBottom: 8 }}>
                                {r.parkIt ? <Flag danger text={t('vault.recalls.parkIt')} /> : null}
                                {r.parkOutside ? <Flag text={t('vault.recalls.parkOutside')} /> : null}
                                {r.overTheAirUpdate ? <Flag text={t('vault.recalls.ota')} /> : null}
                            </View>
                        ) : null}
                        {day(r.reportedOn) ? <Text className="font-outfit-regular" style={{ fontSize: 13, color: '#6B7690' }}>{t('vault.recalls.reportedOn', { date: day(r.reportedOn) })}</Text> : null}
                        <Text className="font-outfit-bold" style={{ fontSize: 16, color: '#0B1530', marginTop: 2 }}>{r.component || t('vault.recalls.noComponent')}</Text>
                        {r.campaignNumber ? <Text className="font-outfit-regular" style={{ fontSize: 13, color: '#6B7690', marginTop: 1 }}>{r.campaignNumber}</Text> : null}
                        <Block label={t('vault.recalls.risk')} text={r.consequence} lines={open ? undefined : 3} />
                        {open ? <Block label={t('vault.recalls.what')} text={r.summary} /> : null}
                        {open ? <Block label={t('vault.recalls.fix')} text={r.remedy} /> : null}
                        <Text className="font-outfit-bold" style={{ fontSize: 14, color: '#1E56E3', marginTop: 10 }}>{t(open ? 'vault.recalls.less' : 'vault.recalls.more')}</Text>
                    </TouchableOpacity>
                    );
                })}
                <Text className="font-outfit-regular" style={{ fontSize: 13, lineHeight: 18, color: '#8C96AE' }}>{t('vault.recalls.source')}</Text>
            </View>
        </OwnerSheet>
    );
}
