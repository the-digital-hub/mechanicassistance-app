import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import * as DocumentPicker from 'expo-document-picker';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Platform, Text, TextInput, TouchableOpacity, View } from 'react-native';

import { OwnerSheet } from '@/components/dashboard/OwnerHomeBlocks';
import { vehicleVaultDAO, type VaultDocumentKind, type VaultEntryKind } from '@/lib/dao/VehicleVaultDAO';
import { parseCostCents, parseMileage, toDay } from '@/lib/vault/history';
import { BUTTON_RADIUS } from '@/lib/ui/floatingFooter';

type Mode = VaultEntryKind | 'document';
const MODES: Mode[] = ['service', 'repair', 'inspection', 'document'];
const DOC_KINDS: VaultDocumentKind[] = ['registration', 'insurance', 'invoice', 'inspection', 'other'];

const INPUT = { height: 48, fontSize: 16, color: '#0B1530', paddingHorizontal: 14, borderRadius: 12, borderWidth: 1, borderColor: '#D5DAE6', backgroundColor: '#FFFFFF' } as const;

function Label({ children }: { children: string }) {
    return <Text className="font-outfit-medium" style={{ fontSize: 13, color: '#6B7690', marginBottom: 6 }}>{children}</Text>;
}

function Pill({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
    return (
        <TouchableOpacity onPress={onPress} activeOpacity={0.8} accessibilityRole="button" accessibilityState={{ selected: on }} style={{ paddingHorizontal: 14, minHeight: 40, borderRadius: 100, justifyContent: 'center', backgroundColor: on ? '#1E56E3' : '#E6EAF2' }}>
            <Text className="font-outfit-bold" style={{ fontSize: 14, color: on ? '#FFFFFF' : '#4A5470' }}>{label}</Text>
        </TouchableOpacity>
    );
}

/** A day: the compact system picker on iOS, a button that opens the dialog on Android. */
function DayField({ value, max, min, onChange, locale }: { value: Date; max?: Date; min?: Date; onChange: (d: Date) => void; locale: string }) {
    const [open, setOpen] = useState(false);
    const handle = (e: DateTimePickerEvent, d?: Date) => {
        if (Platform.OS !== 'ios') setOpen(false);
        if (e.type === 'set' && d) onChange(d);
    };
    const picker = <DateTimePicker value={value} mode="date" display={Platform.OS === 'ios' ? 'compact' : 'default'} maximumDate={max} minimumDate={min} locale={locale} accentColor="#1E56E3" themeVariant="light" onChange={handle} />;
    if (Platform.OS === 'ios') return <View style={{ alignItems: 'flex-start', justifyContent: 'center', height: 48 }}>{picker}</View>;
    return (
        <>
            <TouchableOpacity onPress={() => setOpen(true)} accessibilityRole="button" style={{ ...INPUT, justifyContent: 'center' }}>
                <Text className="font-outfit-medium" style={{ fontSize: 16, color: '#0B1530' }}>{value.toLocaleDateString(locale)}</Text>
            </TouchableOpacity>
            {open ? picker : null}
        </>
    );
}

/**
 * "Add to your vault": a service, repair or inspection done outside the platform (entry), or a document to keep (registration,
 * insurance, invoice…). Entries take a day that is never in the future; a mileage given here also becomes a dated reading.
 */
export function AddVaultSheet({ visible, onClose, vehicleId, onSaved, preset }: { visible: boolean; onClose: () => void; vehicleId: string | null; onSaved: () => void; /** Opens on a document of this kind (a suggestion asked for it) instead of a service entry. */ preset?: VaultDocumentKind | null }) {
    const { t, i18n } = useTranslation();
    const [mode, setMode] = useState<Mode>('service');
    const [title, setTitle] = useState('');
    const [day, setDay] = useState(new Date());
    const [mileage, setMileage] = useState('');
    const [provider, setProvider] = useState('');
    const [cost, setCost] = useState('');
    const [docKind, setDocKind] = useState<VaultDocumentKind>('insurance');
    const [file, setFile] = useState<{ uri: string; name?: string; mimeType?: string } | null>(null);
    const [hasExpiry, setHasExpiry] = useState(false);
    const [expiry, setExpiry] = useState(() => new Date(Date.now() + 365 * 86_400_000));
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        if (!visible) return;
        setMode(preset ? 'document' : 'service'); setTitle(''); setDay(new Date()); setMileage(''); setProvider(''); setCost('');
        setDocKind(preset ?? 'insurance'); setFile(null); setHasExpiry(false); setError(null);
    }, [visible, preset]);

    const isDoc = mode === 'document';
    const ready = !!vehicleId && title.trim().length > 0 && (!isDoc || !!file);

    const pickFile = async () => {
        const res = await DocumentPicker.getDocumentAsync({ type: ['application/pdf', 'image/*'], copyToCacheDirectory: true });
        if (res.canceled || !res.assets?.length) return;
        const a = res.assets[0];
        setFile({ uri: a.uri, name: a.name, mimeType: a.mimeType });
        if (!title.trim() && a.name) setTitle(a.name.replace(/\.[^.]+$/, ''));
    };

    const save = async () => {
        if (!vehicleId || !ready || saving) return;
        setSaving(true);
        setError(null);
        try {
            if (isDoc && file) {
                await vehicleVaultDAO.addDocument(vehicleId, file, { kind: docKind, title: title.trim(), documentDate: toDay(new Date()), expiresAt: hasExpiry ? toDay(expiry) : null });
            } else {
                await vehicleVaultDAO.createEntry(vehicleId, {
                    kind: mode as VaultEntryKind,
                    occurredOn: toDay(day),
                    title: title.trim(),
                    mileage: parseMileage(mileage),
                    provider: provider.trim() || null,
                    costCents: parseCostCents(cost),
                });
            }
            onSaved();
            onClose();
        } catch {
            setError(t('vault.add.failed'));
        } finally {
            setSaving(false);
        }
    };

    return (
        <OwnerSheet visible={visible} title={t('vault.add.title')} subtitle={t(isDoc ? 'vault.add.subtitleDoc' : 'vault.add.subtitle')} onClose={onClose} scrollBody>
            <View style={{ gap: 14 }}>
                <View className="flex-row flex-wrap" style={{ gap: 8 }}>
                    {MODES.map((m) => <Pill key={m} label={t(`vault.add.mode.${m}`)} on={mode === m} onPress={() => setMode(m)} />)}
                </View>

                {isDoc ? (
                    <View>
                        <Label>{t('vault.add.docKind')}</Label>
                        <View className="flex-row flex-wrap" style={{ gap: 8 }}>
                            {DOC_KINDS.map((k) => <Pill key={k} label={t(`vault.docKind.${k}`)} on={docKind === k} onPress={() => setDocKind(k)} />)}
                        </View>
                    </View>
                ) : null}

                <View>
                    <Label>{t(isDoc ? 'vault.add.docTitle' : 'vault.add.what')}</Label>
                    <TextInput value={title} onChangeText={setTitle} maxLength={120} placeholder={t(isDoc ? 'vault.add.docTitlePlaceholder' : 'vault.add.whatPlaceholder')} placeholderTextColor="#9CA3AF" className="font-outfit-medium" style={INPUT} />
                </View>

                {isDoc ? (
                    <>
                        <TouchableOpacity onPress={pickFile} activeOpacity={0.8} accessibilityRole="button" style={{ minHeight: 48, borderRadius: BUTTON_RADIUS, backgroundColor: '#E6EAF2', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14 }}>
                            <Text className="font-outfit-bold" style={{ fontSize: 15, color: '#4A5470' }} numberOfLines={1}>{file ? (file.name ?? t('vault.add.fileChosen')) : t('vault.add.chooseFile')}</Text>
                        </TouchableOpacity>
                        <View>
                            <Pill label={t(hasExpiry ? 'vault.add.hasExpiry' : 'vault.add.addExpiry')} on={hasExpiry} onPress={() => setHasExpiry((v) => !v)} />
                            {hasExpiry ? (
                                <View style={{ marginTop: 10 }}>
                                    <Label>{t('vault.add.expires')}</Label>
                                    <DayField value={expiry} min={new Date()} onChange={setExpiry} locale={i18n.language} />
                                </View>
                            ) : null}
                        </View>
                    </>
                ) : (
                    <>
                        <View className="flex-row" style={{ gap: 12 }}>
                            <View style={{ flex: 1 }}>
                                <Label>{t('vault.add.date')}</Label>
                                <DayField value={day} max={new Date()} onChange={setDay} locale={i18n.language} />
                            </View>
                            <View style={{ flex: 1 }}>
                                <Label>{t('vault.add.mileage')}</Label>
                                <TextInput value={mileage} onChangeText={(v) => setMileage(v.replace(/[^0-9]/g, ''))} keyboardType="number-pad" maxLength={7} placeholder={t('vault.add.optional')} placeholderTextColor="#9CA3AF" className="font-outfit-medium" style={INPUT} />
                            </View>
                        </View>
                        <View className="flex-row" style={{ gap: 12 }}>
                            <View style={{ flex: 1 }}>
                                <Label>{t('vault.add.provider')}</Label>
                                <TextInput value={provider} onChangeText={setProvider} maxLength={80} placeholder={t('vault.add.optional')} placeholderTextColor="#9CA3AF" className="font-outfit-medium" style={INPUT} />
                            </View>
                            <View style={{ flex: 1 }}>
                                <Label>{t('vault.add.cost')}</Label>
                                <TextInput value={cost} onChangeText={setCost} keyboardType="decimal-pad" maxLength={9} placeholder={t('vault.add.optional')} placeholderTextColor="#9CA3AF" className="font-outfit-medium" style={INPUT} />
                            </View>
                        </View>
                    </>
                )}

                {error ? <Text className="font-outfit-regular" style={{ fontSize: 13, color: '#D14343' }}>{error}</Text> : null}

                <TouchableOpacity onPress={save} disabled={!ready || saving} activeOpacity={0.85} accessibilityRole="button" style={{ opacity: !ready || saving ? 0.55 : 1 }} testID="vault-save">
                    <LinearGradient colors={['#2B66F8', '#081E72']} start={{ x: 0, y: 1 }} end={{ x: 1, y: 0 }} style={{ borderRadius: BUTTON_RADIUS, paddingVertical: 15, alignItems: 'center' }}>
                        {saving ? <ActivityIndicator color="#FFFFFF" /> : <Text className="font-outfit-bold" style={{ fontSize: 16, color: '#FFFFFF' }}>{t(isDoc ? 'vault.add.saveDoc' : 'vault.add.save')}</Text>}
                    </LinearGradient>
                </TouchableOpacity>
                <TouchableOpacity onPress={onClose} activeOpacity={0.8} accessibilityRole="button" style={{ minHeight: 48, borderRadius: BUTTON_RADIUS, backgroundColor: '#E6EAF2', alignItems: 'center', justifyContent: 'center' }}>
                    <Text className="font-outfit-bold" style={{ fontSize: 15, color: '#4A5470' }}>{t('vault.add.cancel')}</Text>
                </TouchableOpacity>
            </View>
        </OwnerSheet>
    );
}
