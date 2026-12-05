import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Text, TouchableOpacity, View } from 'react-native';

import { OwnerSheet } from '@/components/dashboard/OwnerHomeBlocks';
import { FileViewerModal } from '@/components/vault/FileViewerModal';
import { absoluteMediaUrl, type ObdCode } from '@/lib/dao/OnSiteDAO';
import { requestObdDAO, type RequestObdReport } from '@/lib/dao/RequestObdDAO';
import type { VaultItem } from '@/lib/dao/VehicleVaultDAO';
import { BUTTON_RADIUS } from '@/lib/ui/floatingFooter';

const SEVERITY: Record<string, { color: string; bg: string }> = {
    High: { color: '#B4231E', bg: '#FDECEC' },
    Medium: { color: '#9A5B00', bg: '#FFF1D6' },
    Low: { color: '#4A5470', bg: '#E6EAF2' },
};

/** The codes a vault item carries when the full report can't be read (older scans, or one tied to a visit and not a request). */
function codesFromItem(item: VaultItem | null): ObdCode[] {
    const raw = (item?.details as { codes?: unknown } | null | undefined)?.codes;
    if (!Array.isArray(raw)) return [];
    return raw.filter((c): c is string => typeof c === 'string').map((code) => ({ code, severity: null, description: null, suggestion: null }));
}

/** An OBD scan from the vault's timeline: its codes with what they mean, a VIN warning, and the original file. */
export function ObdReportSheet({ item, onClose }: { item: VaultItem | null; onClose: () => void }) {
    const { t, i18n } = useTranslation();
    const lang: 'en' | 'es' = i18n.language?.startsWith('es') ? 'es' : 'en';
    const [report, setReport] = useState<RequestObdReport | null>(null);
    const [loading, setLoading] = useState(false);
    const [opening, setOpening] = useState(false);
    const [fileError, setFileError] = useState(false);
    const [fileUrl, setFileUrl] = useState<string | null>(null);
    // iOS cannot show a modal over one that is still animating: the sheet steps aside, the file opens, and the sheet comes back after it.
    const [aside, setAside] = useState(false);

    const requestId = item?.requestId ?? null;
    useEffect(() => {
        setReport(null);
        setFileError(false);
        setFileUrl(null);
        setAside(false);
        if (!requestId) return;
        let alive = true;
        setLoading(true);
        requestObdDAO.get(requestId)
            .then((r) => { if (alive) setReport(r); })
            .catch(() => undefined)
            .finally(() => { if (alive) setLoading(false); });
        return () => { alive = false; };
    }, [requestId]);

    const codes = report?.codes?.length ? report.codes : codesFromItem(item);

    // The link is signed per tap and lives a few minutes: ask again each time, never keep it.
    const openFile = async () => {
        if (!requestId) return;
        setOpening(true);
        setFileError(false);
        try {
            const link = await requestObdDAO.fileLink(requestId);
            const url = absoluteMediaUrl(link.url);
            setAside(true);
            setTimeout(() => setFileUrl(url), 450);
        } catch {
            setFileError(true);
        } finally {
            setOpening(false);
        }
    };

    const closeFile = () => {
        setFileUrl(null);
        setTimeout(() => setAside(false), 450);
    };

    return (
        <>
        <OwnerSheet visible={!!item && !aside} title={t('vault.obd.title')} subtitle={t('vault.obd.subtitle')} onClose={onClose} scrollBody>
            <View style={{ gap: 12 }}>
                {loading ? <ActivityIndicator color="#0047AB" /> : null}

                {report?.vinMismatch ? (
                    <View style={{ backgroundColor: '#FFF4E5', borderRadius: 14, borderWidth: 1, borderColor: '#F6D9A8', padding: 12 }}>
                        <Text className="font-outfit-regular" style={{ fontSize: 14, lineHeight: 19, color: '#8A5200' }}>{t('vault.obd.vinMismatch')}</Text>
                    </View>
                ) : null}

                {report?.status === 'processing' ? (
                    <Text className="font-outfit-regular" style={{ fontSize: 15, color: '#6B7690' }}>{t('vault.obd.processing')}</Text>
                ) : null}

                {codes.length > 0 ? (
                    <View style={{ borderRadius: 16, borderWidth: 1, borderColor: '#E3E8F2', backgroundColor: '#FFFFFF', paddingHorizontal: 14 }}>
                        {codes.map((c, idx) => {
                            const sev = c.severity ? SEVERITY[c.severity] : null;
                            return (
                                <View key={c.code} style={{ paddingVertical: 12, borderTopWidth: idx === 0 ? 0 : 1, borderTopColor: '#EDF0F6' }}>
                                    <View className="flex-row items-center justify-between" style={{ gap: 8 }}>
                                        <Text className="font-outfit-bold" style={{ fontSize: 16, color: '#0B1530' }}>{c.code}</Text>
                                        {sev && c.severity ? (
                                            <View style={{ paddingHorizontal: 10, paddingVertical: 3, borderRadius: 100, backgroundColor: sev.bg }}>
                                                <Text className="font-outfit-bold" style={{ fontSize: 13, color: sev.color }}>{t(`appointments.onSite.obd.severity.${c.severity}`)}</Text>
                                            </View>
                                        ) : null}
                                    </View>
                                    <Text className="font-outfit-regular" style={{ fontSize: 14, lineHeight: 19, color: '#6B7690', marginTop: 2 }}>
                                        {c.description?.[lang] ?? t('vault.obd.noDescription')}
                                    </Text>
                                </View>
                            );
                        })}
                    </View>
                ) : !loading && report?.status !== 'processing' ? (
                    <Text className="font-outfit-regular" style={{ fontSize: 15, color: '#6B7690' }}>{t('vault.obd.noCodes')}</Text>
                ) : null}

                <Text className="font-outfit-regular" style={{ fontSize: 13, lineHeight: 18, color: '#8C96AE' }}>{t('vault.obd.note')}</Text>

                {requestId && report?.documentKey ? (
                    <>
                        <TouchableOpacity onPress={openFile} disabled={opening} activeOpacity={0.8} accessibilityRole="button" style={{ minHeight: 48, borderRadius: BUTTON_RADIUS, backgroundColor: '#E6EAF2', alignItems: 'center', justifyContent: 'center' }} testID="vault-obd-file">
                            {opening ? <ActivityIndicator color="#4A5470" /> : <Text className="font-outfit-bold" style={{ fontSize: 15, color: '#4A5470' }}>{t('vault.obd.openFile')}</Text>}
                        </TouchableOpacity>
                        {fileError ? <Text className="font-outfit-regular" style={{ fontSize: 13, color: '#D14343' }}>{t('vault.obd.openFileError')}</Text> : null}
                    </>
                ) : null}
            </View>
        </OwnerSheet>
        <FileViewerModal url={fileUrl} title={t('vault.obd.title')} onClose={closeFile} />
        </>
    );
}
