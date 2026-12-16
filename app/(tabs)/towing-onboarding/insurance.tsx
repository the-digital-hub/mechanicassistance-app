import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Keyboard } from 'react-native';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { CalendarPanel, DateField } from '@/components/scheduled/DateTime';
import { FieldLabel, Footer, Note, SC, StepHead, TextField, WizardHeader } from '@/components/scheduled/ui';
import { DocumentUploadCard } from '@/components/ui/DocumentUploadCard';
import { KeyboardAwareScrollView } from '@/components/ui/KeyboardAwareScrollView';
import { Timeline } from '@/components/ui/RequestSteps';
import { TOWING_FLAGS } from '@/lib/config/towingOnboardingFlags';
import type { LegalDocument } from '@/lib/dao/interfaces';
import { pickAndUploadLegalDocument } from '@/lib/legal-documents';
import { dateFromKey } from '@/lib/scheduled/draft';
import { ApiError } from '@/lib/api/types';
import { towingProviderDAO } from '@/lib/dao/TowingProviderDAO';
import { useLeaveManage, useManageMode } from '@/lib/towing/manageMode';
import { setupStepKeys } from '@/lib/towing/setupSteps';
import { useTowingOnboarding } from '@/lib/towing/useTowingOnboarding';
import { appAlert } from '@/lib/ui/appAlert';

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

/** A calendar that opens above its field, over the content, so nothing is pushed down and the keyboard, which sits below, is never in its way. */
const ABOVE = { position: 'absolute', left: 0, right: 0, bottom: '100%', marginBottom: 8, zIndex: 20, elevation: 8 } as const;

/**
 * The commercial policy (TOW-ONB-07): the file, picked and uploaded the way a technician uploads theirs (the backend reads the policy from it),
 * and its data. `insuranceVerified` is never sent: staff verifies it. The file is only offered while `PRIVATE_DOC_UPLOAD` is on (or in a
 * development build), because production still stores documents without the private bucket (GAP-TOW-P1-07).
 */
export default function TowingInsuranceScreen() {
    const router = useRouter();
    const { t, i18n } = useTranslation();
    const managing = useManageMode();
    const leaveManage = useLeaveManage();
    const locale = i18n?.language ?? 'en';
    // Which date is open on its calendar. The dates are picked, never typed, so the keyboard stays down for them.
    const [openDate, setOpenDate] = useState<'start' | 'end' | null>(null);
    const [insuredName, setInsuredName] = useState('');
    const [carrierName, setCarrierName] = useState('');
    const [policyNumber, setPolicyNumber] = useState('');
    const [effectiveDate, setEffectiveDate] = useState('');
    const [expirationDate, setExpirationDate] = useState('');
    const [saving, setSaving] = useState(false);
    const [datesBad, setDatesBad] = useState(false);
    const [policyFile, setPolicyFile] = useState<LegalDocument | null>(null);
    const [uploading, setUploading] = useState(false);
    const [uploadError, setUploadError] = useState<string | null>(null);
    const canUpload = TOWING_FLAGS.PRIVATE_DOC_UPLOAD || __DEV__;
    const { snapshot } = useTowingOnboarding();
    const keys = setupStepKeys(snapshot);

    const filled = insuredName.trim() && carrierName.trim() && policyNumber.trim() && effectiveDate.trim() && expirationDate.trim();

    const today = new Date();
    const yearsFrom = (n: number) => new Date(today.getFullYear() + n, today.getMonth(), today.getDate());
    // A policy usually began within the last few years and runs a year or so ahead; it cannot end before it begins.
    const startMin = yearsFrom(-5);
    const startMax = yearsFrom(1);
    const endMin = effectiveDate ? dateFromKey(effectiveDate) : today;
    const endMax = yearsFrom(6);
    // Starting on or after the end clears the end: it has to be picked again, after the new start.
    const pickStart = (key: string) => {
        setEffectiveDate(key);
        if (expirationDate && Date.parse(expirationDate) <= Date.parse(key)) setExpirationDate('');
    };
    const toggleDate = (which: 'start' | 'end') => {
        Keyboard.dismiss();
        setOpenDate((cur) => (cur === which ? null : which));
    };

    async function pickPolicy(source: 'file' | 'camera') {
        setUploadError(null);
        setUploading(true);
        try {
            const result = await pickAndUploadLegalDocument('LIABILITY_INSURANCE', source);
            if (result.status === 'error') setUploadError(t(result.errorKey, result.errorParams));
            else if (result.status === 'ok') setPolicyFile(result.document);
        } catch {
            setUploadError(t('setup.legalDocs.errorUpload'));
        } finally {
            setUploading(false);
        }
    }

    async function save() {
        const datesOk = ISO_DAY.test(effectiveDate) && ISO_DAY.test(expirationDate) && Date.parse(expirationDate) > Date.parse(effectiveDate);
        setDatesBad(!datesOk);
        if (!datesOk) return;
        setSaving(true);
        try {
            await towingProviderDAO.saveInsurance({
                insuredName: insuredName.trim(),
                carrierName: carrierName.trim(),
                policyNumber: policyNumber.trim(),
                effectiveDate,
                expirationDate,
            });
            if (managing) leaveManage();
            else router.back();
        } catch (error) {
            // A 403 is the account lacking the permission to write a policy (the endpoint asks for a staff one today): say so plainly instead of
            // "check the data". The server's own reason is shown only in development, where it helps and cannot confuse a provider.
            const forbidden = error instanceof ApiError && error.statusCode === 403;
            const reason = __DEV__ && error instanceof ApiError ? error.apiMessage : '';
            if (error instanceof ApiError) console.warn('[towing-insurance] save failed', error.statusCode, error.apiMessage);
            const body = t(forbidden ? 'towingOnboarding.insurance.saveForbidden' : 'towingOnboarding.insurance.saveFailed');
            appAlert(t('towingOnboarding.insurance.saveFailedTitle'), reason ? `${body}\n\n${reason}` : body);
        } finally {
            setSaving(false);
        }
    }

    return (
        <View className="flex-1" style={{ backgroundColor: SC.page }} testID="towing-insurance">
            <WizardHeader title={t('towingOnboarding.insurance.title')} onBack={() => (managing ? leaveManage() : router.back())} />
                <KeyboardAwareScrollView align="nearest" contentContainerStyle={{ paddingHorizontal: 20, paddingTop: managing ? 30 : 14, paddingBottom: 140, gap: 20 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
                    {managing ? null : <Timeline steps={keys.map((key) => ({ key, label: t(`towingOnboarding.steps.${key}.title`) }))} current={Math.max(0, keys.indexOf('insurance'))} gap={20} flush />}
                    <StepHead eyebrow={(managing ? t('profile.roleTowing') : t('requestSteps.eyebrow', { n: keys.indexOf('insurance') + 1, name: t('towingOnboarding.steps.insurance.title') })).toUpperCase()} title={t('towingOnboarding.steps.insurance.title')} sub={t(canUpload ? 'towingOnboarding.insurance.introUpload' : 'towingOnboarding.insurance.intro')} />
                    {canUpload ? (
                        <DocumentUploadCard
                            label={t('towingOnboarding.insurance.policyFile')}
                            document={policyFile}
                            uploading={uploading}
                            error={uploadError}
                            note={t('towingOnboarding.insurance.policyFileNote')}
                            onPick={() => void pickPolicy('file')}
                            onTakePhoto={() => void pickPolicy('camera')}
                            onRemove={() => setPolicyFile(null)}
                        />
                    ) : null}
                    <View style={{ gap: 12 }}>
                        <View><FieldLabel>{t('towingOnboarding.insurance.insuredName')}</FieldLabel><TextField value={insuredName} onChangeText={setInsuredName} autoCapitalize="words" testID="towing-insurance-insured" /></View>
                        <View><FieldLabel>{t('towingOnboarding.insurance.carrierName')}</FieldLabel><TextField value={carrierName} onChangeText={setCarrierName} autoCapitalize="words" testID="towing-insurance-carrier" /></View>
                        <View><FieldLabel>{t('towingOnboarding.insurance.policyNumber')}</FieldLabel><TextField value={policyNumber} onChangeText={setPolicyNumber} autoCapitalize="characters" testID="towing-insurance-policy" /></View>
                    </View>
                    <View style={{ gap: 12 }}>
                        <View style={{ zIndex: openDate === 'start' ? 20 : 0 }}>
                            <FieldLabel>{t('towingOnboarding.insurance.effectiveDate')}</FieldLabel>
                            <DateField value={effectiveDate} min={startMin} max={startMax} locale={locale} onChange={pickStart} accessibilityLabel={t('towingOnboarding.insurance.effectiveDate')} hidePicker open={openDate === 'start'} onToggle={() => toggleDate('start')} />
                            {openDate === 'start' ? <View style={ABOVE}><CalendarPanel value={effectiveDate} min={startMin} max={startMax} initial={today} locale={locale} onChange={pickStart} onClose={() => setOpenDate(null)} /></View> : null}
                        </View>
                        <View style={{ zIndex: openDate === 'end' ? 20 : 0 }}>
                            <FieldLabel>{t('towingOnboarding.insurance.expirationDate')}</FieldLabel>
                            <DateField value={expirationDate} min={endMin} max={endMax} locale={locale} onChange={setExpirationDate} accessibilityLabel={t('towingOnboarding.insurance.expirationDate')} hidePicker open={openDate === 'end'} onToggle={() => toggleDate('end')} />
                            {openDate === 'end' ? <View style={ABOVE}><CalendarPanel value={expirationDate} min={endMin} max={endMax} initial={endMin} locale={locale} onChange={setExpirationDate} onClose={() => setOpenDate(null)} /></View> : null}
                        </View>
                    </View>
                    {datesBad ? <Note tone="amber">{t('towingOnboarding.insurance.invalidDates')}</Note> : null}
                </KeyboardAwareScrollView>
            <Footer label={t('towingOnboarding.insurance.save')} onPress={() => void save()} disabled={!filled} loading={saving} tone="confirm" />
        </View>
    );
}
