import React from 'react';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '@expo/vector-icons';
import { ActivityIndicator, LayoutAnimation, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { ObdCode, onSiteDAO, OnSiteVisit } from '@/lib/dao/OnSiteDAO';
import { MediaSlot, Picked } from './MediaSlot';
import { TYPE } from '@/lib/ui/type';
import { Card, CardTitle, OS, Tip } from './ui';
import { VinMismatchModal } from './VinMismatchModal';
import { appAlert } from '@/lib/ui/appAlert';
import { isObdSkipped, setObdSkipped } from '@/lib/obd/skipped';

// The OBD scanner report of a visit: upload the file (its trouble codes are
// read in the background by the document service), see the codes with what
// they mean, or type them in when there is no readable file.

/** SAE J2012 trouble code: P/B/C/U, a digit 0-3, three hex digits. */
const OBD_CODE = /^[PBCU][0-3][0-9A-F]{3}$/;
const VIN = /^[A-HJ-NPR-Z0-9]{17}$/;

const SEVERITY_STYLE: Record<string, { color: string; bg: string }> = {
    High: { color: '#B4231E', bg: '#FBEDED' },
    Medium: { color: OS.orangeText, bg: OS.orangeSoft },
    Low: { color: OS.muted, bg: OS.page },
};

interface ObdPanelProps {
    appointmentId: string;
    visit: OnSiteVisit | null;
    onVisit: (visit: OnSiteVisit) => void;
    /** Hide the file slot (codes and manual entry only). */
    allowUpload?: boolean;
    /** Smaller type and fields in the manual entry (the sheet over the dashboard); the on-site flow keeps its own size. */
    dense?: boolean;
    /**
     * The sheet over the dashboard (closed services still missing their report): no typing codes or the VIN by hand there. In its place the
     * technician can say they will not upload it (they do not have it), which takes the service out of the reminder; `onSkipChange` says when.
     */
    replaceManualWithSkip?: boolean;
    onSkipChange?: (skipped: boolean) => void;
}

export function ObdPanel({ appointmentId, visit, onVisit, allowUpload = true, dense = false, replaceManualWithSkip = false, onSkipChange }: ObdPanelProps) {
    const { t, i18n } = useTranslation();
    const k = 'appointments.onSite.obd';
    const lang: 'en' | 'es' = i18n.language?.startsWith('en') ? 'en' : 'es';
    // Sizes of the manual entry: the same as always, or a size down when `dense`.
    const manual = dense
        ? { title: { fontSize: 16, lineHeight: 22 }, label: { fontSize: 13, lineHeight: 17 }, field: { fontSize: 14, lineHeight: 19, height: 42 }, action: { fontSize: 14, lineHeight: 19 }, actionWidth: 64, toggleHeight: 52 }
        : { title: TYPE.question, label: TYPE.helper, field: { ...TYPE.body, height: 48 }, action: TYPE.body, actionWidth: 76, toggleHeight: 56 };

    const [suggestionsOpen, setSuggestionsOpen] = React.useState(false);
    // Typing a code or the VIN by hand is the exception, so it stays folded unless something is already typed in.
    const [manualOpen, setManualOpen] = React.useState(() => !!visit?.obdVin || (visit?.obdStatus === 'manual'));
    const [input, setInput] = React.useState('');
    const [inputError, setInputError] = React.useState<string | null>(null);
    const [saving, setSaving] = React.useState(false);
    const [vin, setVin] = React.useState(visit?.obdVin ?? '');
    const [vinError, setVinError] = React.useState<string | null>(null);

    // "I will not upload it": kept on this phone (lib/obd/skipped.ts), asked with a confirmation and undoable.
    const [skipped, setSkipped] = React.useState(false);
    React.useEffect(() => {
        let alive = true;
        void isObdSkipped(appointmentId).then((v) => { if (alive) setSkipped(v); });
        return () => { alive = false; };
    }, [appointmentId]);
    const changeSkip = (value: boolean) => {
        setSkipped(value);
        void setObdSkipped(appointmentId, value);
        onSkipChange?.(value);
    };
    const askSkip = () =>
        appAlert(t(`${k}.skipTitle`), t(`${k}.skipMessage`), [
            { text: t(`${k}.skipConfirm`), style: 'secondary', onPress: () => changeSkip(true) },
            { text: t(`${k}.skipKeep`), style: 'cancel' },
        ], { tone: 'info', icon: 'document-outline' });

    const status = visit?.obdStatus ?? 'none';
    const codes: ObdCode[] = visit?.obdCodes ?? [];
    const fileName = visit?.obdDocumentKey?.split('/').pop();
    const reportIn = !!visit?.obdDocumentKey && status !== 'failed';
    const anySuggestion = codes.some((c) => c.suggestion);

    const upload = async (file: Picked) => {
        const updated = await onSiteDAO.attachObdReport(appointmentId, file.uri, file.name, file.mimeType);
        onVisit(updated);
    };

    const saveCodes = async (list: string[], withVin?: string) => {
        setSaving(true);
        try {
            onVisit(await onSiteDAO.setObdCodes(appointmentId, list, withVin));
        } catch {
            appAlert(t('appointments.onSite.common.error'));
        } finally {
            setSaving(false);
        }
    };

    const addCode = () => {
        const code = input.trim().toUpperCase();
        if (!OBD_CODE.test(code)) {
            setInputError(t(`${k}.invalid`));
            return;
        }
        setInputError(null);
        setInput('');
        if (codes.some((c) => c.code === code)) return;
        void saveCodes([...codes.map((c) => c.code), code]);
    };

    // The VIN is compared with the request's vehicle on the backend; a mismatch
    // opens VinMismatchModal, which the mechanic has to answer.
    const saveVin = () => {
        const value = vin.replace(/[\s-]/g, '').toUpperCase();
        if (!VIN.test(value)) {
            setVinError(t(`${k}.vinInvalid`));
            return;
        }
        setVinError(null);
        void saveCodes(codes.map((c) => c.code), value);
    };

    const removeCode = (code: string) => void saveCodes(codes.filter((c) => c.code !== code).map((c) => c.code));

    const askVin = visit?.obdVinMismatch === true && !visit.obdVinResolution;

    return (
        <>
            {visit && askVin ? <VinMismatchModal appointmentId={appointmentId} visit={visit} onVisit={onVisit} /> : null}
            {status === 'processing' ? (
                <View className="mx-4 mt-3 flex-row items-center gap-2.5 px-3.5 py-3 rounded-2xl" style={{ backgroundColor: OS.blueSofter }}>
                    <ActivityIndicator size="small" color={OS.blue} />
                    <Text className="flex-1 font-outfit-medium" style={{ ...TYPE.helper, color: OS.blueDark }}>{t(`${k}.processing`)}</Text>
                </View>
            ) : null}
            {status === 'failed' ? <Tip tone="orange">{t(`${k}.failed`)}</Tip> : null}
            {visit?.obdVinMismatch && visit.obdVinResolution ? (
                <Tip tone="orange">
                    {t(`${k}.vinMismatch.answered`, { answer: t(`${k}.vinMismatch.options.${visit.obdVinResolution}`) })}
                </Tip>
            ) : null}

            {codes.length ? (
                <Card>
                    <Text className="font-outfit-bold px-4 pt-3.5 pb-1" style={{ ...TYPE.question, color: OS.text }}>
                        {status === 'manual' ? t(`${k}.manualTitle`) : t(`${k}.codesFound`)}
                    </Text>
                    {codes.map((c, i) => {
                        const severity = c.severity ? SEVERITY_STYLE[c.severity] : null;
                        return (
                            <View key={c.code} className="px-4 py-3" style={i > 0 ? { borderTopWidth: 1, borderTopColor: OS.borderSoft } : undefined}>
                                <View className="flex-row items-center justify-between gap-2">
                                    <Text className="font-outfit-bold" style={{ ...TYPE.body, color: OS.text }}>{c.code}</Text>
                                    <View className="flex-row items-center gap-3">
                                        {severity && c.severity ? (
                                            <View className="px-2.5 py-0.5 rounded-full" style={{ backgroundColor: severity.bg }}>
                                                <Text className="font-outfit-bold" style={{ ...TYPE.caption, color: severity.color }}>
                                                    {t(`${k}.severity.${c.severity}`)}
                                                </Text>
                                            </View>
                                        ) : null}
                                        <TouchableOpacity onPress={() => removeCode(c.code)} disabled={saving}>
                                            <Text className="font-outfit-bold" style={{ ...TYPE.helper, color: OS.red }}>{t(`${k}.remove`)}</Text>
                                        </TouchableOpacity>
                                    </View>
                                </View>
                                <Text className="font-outfit-regular mt-1" style={{ ...TYPE.helper, color: OS.muted }}>
                                    {c.description ? c.description[lang] : t(`${k}.noDescription`)}
                                </Text>
                                {suggestionsOpen && c.suggestion ? (
                                    <View className="mt-2 px-3 py-2.5 rounded-xl" style={{ backgroundColor: OS.blueSofter }}>
                                        <Text className="font-outfit-bold mb-0.5" style={{ ...TYPE.helper, color: OS.blueDark }}>{t(`${k}.aiFix`)}</Text>
                                        <Text className="font-outfit-regular" style={{ ...TYPE.helper, color: OS.text }}>{c.suggestion[lang]}</Text>
                                    </View>
                                ) : null}
                            </View>
                        );
                    })}
                    {anySuggestion ? (
                        <View className="px-4 pt-1 pb-3.5">
                            <TouchableOpacity
                                onPress={() => setSuggestionsOpen((v) => !v)}
                                className="items-center py-3 rounded-[14px]"
                                style={{ backgroundColor: '#E6EAF2' }}
                            >
                                <Text className="font-outfit-bold" style={{ ...TYPE.body, color: '#4A5470' }}>
                                    {suggestionsOpen ? t(`${k}.hideSuggestions`) : t(`${k}.showSuggestions`)}
                                </Text>
                            </TouchableOpacity>
                        </View>
                    ) : null}
                </Card>
            ) : null}

            {/* Two cards, each with its own air: the file with its button, and typing it in (folded). */}
            {allowUpload ? (
                <Card>
                    <View className="p-4">
                        <MediaSlot
                            key={visit?.obdDocumentKey ?? 'none'}
                            kind="file"
                            tile
                            compact
                            padded={false}
                            height={130}
                            title={t(`${k}.file`)}
                            tileIcon="cloud-upload-outline"
                            actionIcon="cloud-upload-outline"
                            actionLabel={t(`${k}.upload`)}
                            placeholder={t(`${k}.placeholder`)}
                            customUpload={upload}
                            existingFileName={fileName}
                        />
                    </View>
                </Card>
            ) : null}
            {/* A report is in (being read or read): the codes and the VIN come from it, so typing them by hand is no longer offered. If it failed, the way out stays. */}
            {replaceManualWithSkip && !reportIn ? (
                skipped ? (
                    <Card>
                        <Text className="font-outfit-regular px-4 pt-3.5" style={{ ...TYPE.helper, color: OS.muted }}>{t(`${k}.skippedNote`)}</Text>
                        <TouchableOpacity onPress={() => changeSkip(false)} className="px-4 pt-2 pb-3.5 self-start" accessibilityRole="button" testID="obd-unskip">
                            <Text className="font-outfit-bold" style={{ fontSize: 14, color: OS.blue }}>{t(`${k}.skipUndo`)}</Text>
                        </TouchableOpacity>
                    </Card>
                ) : (
                    <TouchableOpacity onPress={askSkip} className="items-center py-3.5" hitSlop={8} accessibilityRole="button" testID="obd-skip">
                        <Text className="font-outfit-medium" style={{ fontSize: 14, color: OS.muted }}>{t(`${k}.skipLink`)}</Text>
                    </TouchableOpacity>
                )
            ) : null}
            {reportIn || replaceManualWithSkip ? null : <Card>
                <TouchableOpacity
                    onPress={() => { LayoutAnimation.configureNext(LayoutAnimation.create(220, 'easeInEaseOut', 'opacity')); setManualOpen((v) => !v); }}
                    activeOpacity={0.7}
                    accessibilityRole="button"
                    accessibilityState={{ expanded: manualOpen }}
                    className="flex-row items-center justify-between px-4"
                    style={{ minHeight: manual.toggleHeight }}
                    testID="obd-manual-toggle"
                >
                    <Text className="font-outfit-bold" style={{ ...manual.title, color: OS.text }}>{t(`${k}.moreOptions`)}</Text>
                    <Ionicons name={manualOpen ? 'chevron-up' : 'chevron-down'} size={20} color={OS.muted} />
                </TouchableOpacity>
                {manualOpen ? (
                    <View>
                <Text className="font-outfit-bold px-4 pt-3.5" style={{ ...manual.label, color: OS.text }}>{t(`${k}.codeLabel`)}</Text>
                <View className="flex-row gap-2 px-4 pt-2 pb-3">
                    <TextInput
                        value={input}
                        // No native maxLength: iOS spreads a placeholder longer
                        // than maxLength across the field ("e . g .  P 0 3 0 1").
                        onChangeText={(v) => setInput(v.toUpperCase().slice(0, 5))}
                        onSubmitEditing={addCode}
                        placeholder={t(`${k}.manualPh`)}
                        placeholderTextColor={OS.mutedLight}
                        autoCapitalize="characters"
                        autoCorrect={false}
                        returnKeyType="done"
                        className="flex-1 font-outfit-bold px-3"
                        style={{ ...manual.field, borderRadius: 12, borderWidth: 1.5, borderColor: inputError ? OS.red : OS.border, backgroundColor: OS.page, color: OS.text, textAlign: 'left', letterSpacing: 0 }}
                        testID="obd-code-input"
                    />
                    <TouchableOpacity
                        onPress={addCode}
                        disabled={saving || !input.trim()}
                        className="justify-center items-center px-3.5 rounded-xl"
                        style={{ minWidth: manual.actionWidth, backgroundColor: OS.blueSoft, opacity: saving || !input.trim() ? 0.6 : 1 }}
                    >
                        {saving ? <ActivityIndicator size="small" color={OS.blue} /> : (
                            <Text className="font-outfit-bold" style={{ ...manual.action, color: OS.blue }}>{t(`${k}.add`)}</Text>
                        )}
                    </TouchableOpacity>
                </View>
                {inputError ? (
                    <Text className="font-outfit-medium px-4 pb-3 -mt-1" style={{ ...TYPE.caption, color: OS.red }}>{inputError}</Text>
                ) : null}
                <Text className="font-outfit-bold px-4 pt-1" style={{ ...manual.label, color: OS.text }}>{t(`${k}.vinLabel`)}</Text>
                <View className="flex-row gap-2 px-4 pt-2 pb-3">
                    <TextInput
                        value={vin}
                        onChangeText={(v) => setVin(v.toUpperCase().slice(0, 20))}
                        onSubmitEditing={saveVin}
                        placeholder={t(`${k}.vinPh`)}
                        placeholderTextColor={OS.mutedLight}
                        autoCapitalize="characters"
                        autoCorrect={false}
                        returnKeyType="done"
                        className="flex-1 font-outfit-bold px-3"
                        style={{ ...manual.field, borderRadius: 12, borderWidth: 1.5, borderColor: vinError ? OS.red : OS.border, backgroundColor: OS.page, color: OS.text, textAlign: 'left', letterSpacing: 0 }}
                        testID="obd-vin-input"
                    />
                    <TouchableOpacity
                        onPress={saveVin}
                        disabled={saving || !vin.trim()}
                        className="justify-center items-center px-3.5 rounded-xl"
                        style={{ minWidth: manual.actionWidth, backgroundColor: OS.blueSoft, opacity: saving || !vin.trim() ? 0.6 : 1 }}
                    >
                        <Text className="font-outfit-bold" style={{ ...manual.action, color: OS.blue }}>{t(`${k}.vinSave`)}</Text>
                    </TouchableOpacity>
                </View>
                {vinError ? (
                    <Text className="font-outfit-medium px-4 pb-3 -mt-1" style={{ ...TYPE.caption, color: OS.red }}>{vinError}</Text>
                ) : null}
                    </View>
                ) : null}
            </Card>}
        </>
    );
}
