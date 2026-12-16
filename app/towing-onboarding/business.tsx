import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native';

import { FieldLabel, Footer, Note, SC, StepHead, TextField, WizardHeader } from '@/components/scheduled/ui';
import { Timeline } from '@/components/ui/RequestSteps';
import { towingProviderDAO } from '@/lib/dao/TowingProviderDAO';
import { setupStepKeys } from '@/lib/towing/setupSteps';
import { useTowingOnboarding } from '@/lib/towing/useTowingOnboarding';
import { appAlert } from '@/lib/ui/appAlert';

/**
 * The business and its operating base in one form (TOW-ONB-04/05). The business is a `type: "towing"` organization: created here the
 * first time and then only completed with its base. Only whitelisted fields are sent.
 */
export default function TowingBusinessScreen() {
    const router = useRouter();
    const { t } = useTranslation();
    const { snapshot } = useTowingOnboarding();
    const [name, setName] = useState('');
    const [legalName, setLegalName] = useState('');
    const [contactName, setContactName] = useState('');
    const [contactPhone, setContactPhone] = useState('');
    const [address, setAddress] = useState('');
    const [saving, setSaving] = useState(false);

    const orgId = snapshot?.organization?.id ?? null;
    const hasBase = (snapshot?.branchCount ?? 0) > 0;
    const needsBusiness = !orgId;
    const needsBase = !hasBase;
    const complete = !needsBusiness && !needsBase;
    const keys = setupStepKeys(snapshot);
    const stepPill = (n: number, key: 'business' | 'base') => t('requestSteps.eyebrow', { n, name: t(`towingOnboarding.steps.${key}.title`) }).toUpperCase();
    // The step this screen is: the business first, the base once the business exists.
    const currentStep = keys.indexOf(needsBusiness ? 'business' : needsBase ? 'base' : 'business');
    const valid = (!needsBusiness || name.trim().length >= 2) && (!needsBase || address.trim().length >= 5);

    async function save() {
        setSaving(true);
        try {
            let id = orgId;
            if (!id) {
                const created = await towingProviderDAO.createOrganization({
                    name: name.trim(),
                    ...(legalName.trim() ? { legalName: legalName.trim() } : {}),
                    ...(contactName.trim() ? { contactPersonName: contactName.trim() } : {}),
                    ...(contactPhone.trim() ? { contactPersonPhone: contactPhone.trim() } : {}),
                });
                id = String(created.id ?? '');
            }
            if (needsBase) {
                await towingProviderDAO.createBranch({ name: name.trim() || snapshot?.organization?.name || 'Base', address: address.trim(), ...(contactPhone.trim() ? { contactPhone: contactPhone.trim() } : {}) });
            }
            router.back();
        } catch {
            appAlert(t('towingOnboarding.business.saveFailedTitle'), t('towingOnboarding.business.saveFailed'));
        } finally {
            setSaving(false);
        }
    }

    return (
        <View className="flex-1" style={{ backgroundColor: SC.page }} testID="towing-business">
            <WizardHeader title={t('towingOnboarding.business.title')} onBack={() => router.back()} />
            <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
                <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 14, paddingBottom: 140, gap: 20 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
                    <Timeline steps={keys.map((key) => ({ key, label: t(`towingOnboarding.steps.${key}.title`) }))} current={Math.max(0, currentStep)} gap={20} flush />
                    {complete ? (
                        <>
                            <StepHead eyebrow={stepPill(2, 'business')} title={t('towingOnboarding.steps.business.title')} sub={snapshot?.organization?.name} />
                            <Note tone="green" testID="towing-business-complete">{t('towingOnboarding.business.complete')}</Note>
                        </>
                    ) : null}
                    {complete ? null : needsBusiness
                        ? <StepHead eyebrow={stepPill(2, 'business')} title={t('towingOnboarding.steps.business.title')} sub={t('towingOnboarding.steps.business.sub')} />
                        : <StepHead eyebrow={stepPill(3, 'base')} title={t('towingOnboarding.business.baseTitle')} sub={t('towingOnboarding.business.baseHint')} />}

                    {needsBusiness ? (
                        <View style={{ gap: 12 }}>
                            <View><FieldLabel>{t('towingOnboarding.business.name')}</FieldLabel><TextField value={name} onChangeText={setName} autoCapitalize="words" testID="towing-business-name" /></View>
                            <View>
                                <FieldLabel>{t('towingOnboarding.business.legalName')}</FieldLabel>
                                <TextField value={legalName} onChangeText={setLegalName} autoCapitalize="words" />
                                <Text className="font-outfit-regular" style={{ fontSize: 13, color: SC.muted, marginTop: 4 }}>{t('towingOnboarding.business.legalNameHint')}</Text>
                            </View>
                            <View><FieldLabel>{t('towingOnboarding.business.contactName')}</FieldLabel><TextField value={contactName} onChangeText={setContactName} autoCapitalize="words" /></View>
                            <View><FieldLabel>{t('towingOnboarding.business.contactPhone')}</FieldLabel><TextField value={contactPhone} onChangeText={setContactPhone} keyboardType="phone-pad" /></View>
                        </View>
                    ) : null}

                    {needsBase ? (
                        <View style={{ gap: 12 }}>
                            {needsBusiness ? <StepHead eyebrow={stepPill(3, 'base')} title={t('towingOnboarding.business.baseTitle')} sub={t('towingOnboarding.business.baseHint')} /> : null}
                            <View><FieldLabel>{t('towingOnboarding.business.baseAddress')}</FieldLabel><TextField value={address} onChangeText={setAddress} autoCapitalize="words" testID="towing-business-address" /></View>
                        </View>
                    ) : null}
                </ScrollView>
            </KeyboardAvoidingView>
            {complete ? null : <Footer label={t('towingOnboarding.business.save')} onPress={() => void save()} disabled={!valid} loading={saving} />}
        </View>
    );
}
