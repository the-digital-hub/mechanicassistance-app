import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';

import { FieldLabel, Footer, Note, SC, StepHead, TextField, WizardHeader } from '@/components/scheduled/ui';
import { Timeline } from '@/components/ui/RequestSteps';
import { towingProviderDAO } from '@/lib/dao/TowingProviderDAO';
import { setupStepKeys } from '@/lib/towing/setupSteps';
import { useTowingOnboarding } from '@/lib/towing/useTowingOnboarding';
import { appAlert } from '@/lib/ui/appAlert';

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

/** The data of the commercial policy (TOW-ONB-07). No file leaves the phone, and `insuranceVerified` is never sent: staff verifies it. */
export default function TowingInsuranceScreen() {
    const router = useRouter();
    const { t } = useTranslation();
    const [insuredName, setInsuredName] = useState('');
    const [carrierName, setCarrierName] = useState('');
    const [policyNumber, setPolicyNumber] = useState('');
    const [effectiveDate, setEffectiveDate] = useState('');
    const [expirationDate, setExpirationDate] = useState('');
    const [saving, setSaving] = useState(false);
    const [datesBad, setDatesBad] = useState(false);
    const { snapshot } = useTowingOnboarding();
    const keys = setupStepKeys(snapshot);

    const filled = insuredName.trim() && carrierName.trim() && policyNumber.trim() && effectiveDate.trim() && expirationDate.trim();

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
            router.back();
        } catch {
            appAlert(t('towingOnboarding.insurance.saveFailedTitle'), t('towingOnboarding.insurance.saveFailed'));
        } finally {
            setSaving(false);
        }
    }

    return (
        <View className="flex-1" style={{ backgroundColor: SC.page }} testID="towing-insurance">
            <WizardHeader title={t('towingOnboarding.insurance.title')} onBack={() => router.back()} />
            <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
                <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 14, paddingBottom: 140, gap: 20 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
                    <Timeline steps={keys.map((key) => ({ key, label: t(`towingOnboarding.steps.${key}.title`) }))} current={Math.max(0, keys.indexOf('insurance'))} gap={20} flush />
                    <StepHead eyebrow={t('requestSteps.eyebrow', { n: keys.indexOf('insurance') + 1, name: t('towingOnboarding.steps.insurance.title') }).toUpperCase()} title={t('towingOnboarding.steps.insurance.title')} sub={t('towingOnboarding.insurance.intro')} />
                    <View style={{ gap: 12 }}>
                        <View><FieldLabel>{t('towingOnboarding.insurance.insuredName')}</FieldLabel><TextField value={insuredName} onChangeText={setInsuredName} autoCapitalize="words" /></View>
                        <View><FieldLabel>{t('towingOnboarding.insurance.carrierName')}</FieldLabel><TextField value={carrierName} onChangeText={setCarrierName} autoCapitalize="words" /></View>
                        <View><FieldLabel>{t('towingOnboarding.insurance.policyNumber')}</FieldLabel><TextField value={policyNumber} onChangeText={setPolicyNumber} autoCapitalize="characters" /></View>
                        <View><FieldLabel>{t('towingOnboarding.insurance.effectiveDate')}</FieldLabel><TextField value={effectiveDate} onChangeText={setEffectiveDate} placeholder="2026-01-31" keyboardType="numbers-and-punctuation" /></View>
                        <View><FieldLabel>{t('towingOnboarding.insurance.expirationDate')}</FieldLabel><TextField value={expirationDate} onChangeText={setExpirationDate} placeholder="2027-01-31" keyboardType="numbers-and-punctuation" /></View>
                    </View>
                    {datesBad ? <Note tone="amber">{t('towingOnboarding.insurance.invalidDates')}</Note> : null}
                </ScrollView>
            </KeyboardAvoidingView>
            <Footer label={t('towingOnboarding.insurance.save')} onPress={() => void save()} disabled={!filled} loading={saving} tone="confirm" />
        </View>
    );
}
