import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useProviderVertical } from '@/lib/providers/vertical';
import { Text, View } from 'react-native';

import { FieldLabel, Footer, Note, SC, StepHead, TextField, WizardHeader } from '@/components/scheduled/ui';
import { KeyboardAwareScrollView } from '@/components/ui/KeyboardAwareScrollView';
import { type BusinessInput } from '@/lib/dao/TowingProviderDAO';
import { useLeaveManage, useManageMode } from '@/lib/towing/manageMode';
import { setupStepKeys } from '@/lib/towing/setupSteps';
import { useTowingOnboarding } from '@/lib/towing/useTowingOnboarding';
import { appAlert } from '@/lib/ui/appAlert';

/**
 * The business, on its own (TOW-ONB-04): a `type: "towing"` organization, created here the first time and editable afterwards. The
 * fields start with what is on file and only a change is sent (`PATCH`). The operating base is the next step, in its own screen.
 */
export default function TowingBusinessScreen() {
    const router = useRouter();
    const { t } = useTranslation();
    const { dao, tv, route, from, roleKey } = useProviderVertical();
    const managing = useManageMode();
    const leaveManage = useLeaveManage();
    const { snapshot, reload } = useTowingOnboarding();
    const [name, setName] = useState('');
    const [legalName, setLegalName] = useState('');
    const [contactName, setContactName] = useState('');
    const [contactPhone, setContactPhone] = useState('');
    const [saving, setSaving] = useState(false);

    const org = snapshot?.organization ?? null;
    const orgId = org?.id ?? null;
    const exists = !!orgId;
    const keys = setupStepKeys(snapshot);
    // Inside the tow mode there is no step to number: the pill just names the role.
    const eyebrow = managing ? t(roleKey).toUpperCase() : t('requestSteps.eyebrow', { n: keys.indexOf('business') + 1, total: keys.length, name: tv('steps.business.title') }).toUpperCase();

    // What is on file, so the fields start with it and only a change is sent.
    const initial = { name: org?.name ?? '', legalName: org?.legalName ?? '', contactName: org?.contactName ?? '', contactPhone: org?.contactPhone ?? '' };
    const initialKey = JSON.stringify(initial);
    React.useEffect(() => {
        const i = JSON.parse(initialKey) as typeof initial;
        setName(i.name); setLegalName(i.legalName); setContactName(i.contactName); setContactPhone(i.contactPhone);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [initialKey]);

    const changed = (now: string, before: string) => now.trim() !== before.trim();
    const changes: Partial<BusinessInput> = {
        ...(changed(name, initial.name) ? { name: name.trim() } : {}),
        ...(changed(legalName, initial.legalName) ? { legalName: legalName.trim() } : {}),
        ...(changed(contactName, initial.contactName) ? { contactPersonName: contactName.trim() } : {}),
        ...(changed(contactPhone, initial.contactPhone) ? { contactPersonPhone: contactPhone.trim() } : {}),
    };
    const valid = name.trim().length >= 2;
    const canSave = exists ? valid && Object.keys(changes).length > 0 : valid;

    async function save() {
        setSaving(true);
        try {
            if (!orgId) {
                await dao.createOrganization({
                    name: name.trim(),
                    ...(legalName.trim() ? { legalName: legalName.trim() } : {}),
                    ...(contactName.trim() ? { contactPersonName: contactName.trim() } : {}),
                    ...(contactPhone.trim() ? { contactPersonPhone: contactPhone.trim() } : {}),
                });
            } else {
                await dao.updateOrganization(orgId, changes);
            }
            await reload();
            if (managing) leaveManage();
            else router.back();
        } catch {
            appAlert(tv('business.saveFailedTitle'), tv('business.saveFailed'));
        } finally {
            setSaving(false);
        }
    }

    return (
        <View className="flex-1" style={{ backgroundColor: SC.page }} testID="towing-business">
            <WizardHeader title={tv('business.title')} onBack={() => (managing ? leaveManage() : router.back())} />
                <KeyboardAwareScrollView align="nearest" contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 30, paddingBottom: 140, gap: 20 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
                    <StepHead eyebrow={eyebrow} title={tv('steps.business.title')} sub={exists ? org?.name : tv('steps.business.sub')} />
                    {exists ? <Note tone="green" testID="towing-business-complete">{tv('business.complete')}</Note> : null}

                    <View style={{ gap: 12 }}>
                        <View><FieldLabel>{tv('business.name')}</FieldLabel><TextField value={name} onChangeText={setName} autoCapitalize="words" testID="towing-business-name" /></View>
                        <View>
                            <FieldLabel>{tv('business.legalName')}</FieldLabel>
                            <TextField value={legalName} onChangeText={setLegalName} autoCapitalize="words" testID="towing-business-legal" />
                            <Text className="font-outfit-regular" style={{ fontSize: 13, color: SC.muted, marginTop: 4 }}>{tv('business.legalNameHint')}</Text>
                        </View>
                        <View><FieldLabel>{tv('business.contactName')}</FieldLabel><TextField value={contactName} onChangeText={setContactName} autoCapitalize="words" testID="towing-business-contact" /></View>
                        <View><FieldLabel>{tv('business.contactPhone')}</FieldLabel><TextField value={contactPhone} onChangeText={setContactPhone} keyboardType="phone-pad" testID="towing-business-phone" /></View>
                    </View>
                </KeyboardAwareScrollView>
            <Footer label={tv(exists ? 'business.saveChanges' : 'business.save')} onPress={() => void save()} disabled={!canSave} loading={saving} />
        </View>
    );
}
