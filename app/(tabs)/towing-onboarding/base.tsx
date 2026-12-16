import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useProviderVertical } from '@/lib/providers/vertical';
import { View } from 'react-native';

import { RadiusSlider } from '@/components/scheduled/RadiusSlider';
import { AddressAutocomplete } from '@/components/ui/AddressAutocomplete';
import { FieldLabel, Footer, Note, SC, StepHead, TextField, WizardHeader } from '@/components/scheduled/ui';
import { KeyboardAwareScrollView } from '@/components/ui/KeyboardAwareScrollView';
import { useUser } from '@/context/UserContext';
import { setCoverageRadius, useCoverageRadius } from '@/lib/towing/coverageRadius';
import { useLeaveManage, useManageMode } from '@/lib/towing/manageMode';
import { setupStepKeys } from '@/lib/towing/setupSteps';
import { useTowingOnboarding } from '@/lib/towing/useTowingOnboarding';
import { appAlert } from '@/lib/ui/appAlert';

/**
 * The operating base, on its own (TOW-ONB-05): where the trucks are based. It needs the business first (a base belongs to it); created
 * here the first time and editable afterwards, sending only what changed (`PATCH`).
 */
export default function TowingBaseScreen() {
    const router = useRouter();
    const { t } = useTranslation();
    const { dao, tv, route, from, roleKey } = useProviderVertical();
    const managing = useManageMode();
    const leaveManage = useLeaveManage();
    const { snapshot, loading, reload } = useTowingOnboarding();
    const { user } = useUser();
    const saved = useCoverageRadius(user?.id);
    // The radius starts at what is saved and is only written with the rest of the changes.
    const [radius, setRadius] = useState<number | null>(null);
    const miles = radius ?? saved.miles;
    const radiusChanged = saved.loaded && miles !== saved.miles;
    const [baseName, setBaseName] = useState('');
    const [address, setAddress] = useState('');
    const [phone, setPhone] = useState('');
    const [saving, setSaving] = useState(false);

    const org = snapshot?.organization ?? null;
    const branch = snapshot?.branches?.[0] ?? null;
    const exists = !!branch;
    const keys = setupStepKeys(snapshot);
    // Inside the tow mode there is no step to number: the pill just names the role.
    const eyebrow = managing ? t(roleKey).toUpperCase() : t('requestSteps.eyebrow', { n: keys.indexOf('base') + 1, total: keys.length, name: tv('steps.base.title') }).toUpperCase();

    // What is on file, so the fields start with it and only a change is sent. A new base starts with the business's name.
    const initial = { baseName: branch?.name ?? org?.name ?? '', address: branch?.address ?? '', phone: branch?.phone ?? '' };
    const initialKey = JSON.stringify(initial);
    React.useEffect(() => {
        const i = JSON.parse(initialKey) as typeof initial;
        setBaseName(i.baseName); setAddress(i.address); setPhone(i.phone);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [initialKey]);

    const changed = (now: string, before: string) => now.trim() !== before.trim();
    const changes = {
        ...(changed(baseName, initial.baseName) ? { name: baseName.trim() } : {}),
        ...(changed(address, initial.address) ? { address: address.trim() } : {}),
        ...(changed(phone, initial.phone) ? { contactPhone: phone.trim() } : {}),
    };
    const valid = address.trim().length >= 5 && (!exists || baseName.trim().length >= 2);
    const hasChanges = Object.keys(changes).length > 0;
    const canSave = !!org && (exists ? (hasChanges ? valid : radiusChanged) : valid);

    async function save() {
        setSaving(true);
        try {
            if (branch?.id) {
                if (hasChanges) await dao.updateBranch(branch.id, changes);
            } else {
                await dao.createBranch({ organizationId: org!.id, name: baseName.trim() || org?.name || 'Base', address: address.trim(), ...(phone.trim() ? { contactPhone: phone.trim() } : {}) });
            }
            await setCoverageRadius(user?.id, miles);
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
        <View className="flex-1" style={{ backgroundColor: SC.page }} testID="towing-base">
            <WizardHeader title={tv('steps.base.title')} onBack={() => (managing ? leaveManage() : router.back())} />
                <KeyboardAwareScrollView align="nearest" contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 30, paddingBottom: 140, gap: 20 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
                    <StepHead eyebrow={eyebrow} title={tv('business.baseTitle')} sub={tv('business.baseHint')} />
                    {/* Not while it is still being read: the business is on file, and the warning would flash for a moment first. */}
                    {!org && !loading ? <Note tone="amber" testID="towing-base-needs-business">{tv('base.needsBusiness')}</Note> : null}
                    {exists ? <Note tone="green" testID="towing-base-complete">{tv('base.complete')}</Note> : null}

                    <View style={{ gap: 12 }}>
                        <View><FieldLabel>{tv('business.baseName')}</FieldLabel><TextField value={baseName} onChangeText={setBaseName} autoCapitalize="words" testID="towing-base-name" /></View>
                        {/* Google's suggestions, as everywhere else an address is typed: picking one fills the whole line (street, city, state, zip). It stays editable by hand. */}
                        <View><FieldLabel>{tv('business.baseAddress')}</FieldLabel><AddressAutocomplete value={address} onChangeText={setAddress} onSelect={(a) => setAddress(a.formatted)} testID="towing-base-address" /></View>
                        <View><FieldLabel>{tv('business.basePhone')}</FieldLabel><TextField value={phone} onChangeText={setPhone} keyboardType="phone-pad" testID="towing-base-phone" /></View>
                    </View>

                    <View style={{ gap: 8 }} testID="towing-base-area">
                        <FieldLabel>{tv('base.areaTitle')}</FieldLabel>
                        <RadiusSlider value={miles} onChange={setRadius} label={tv('base.areaLook')} unit={t('scheduled.location.miles', { count: miles })} />
                        <Note tone="blue">{tv('base.areaHint')}</Note>
                    </View>
                </KeyboardAwareScrollView>
            <Footer label={tv(exists ? 'business.saveChanges' : 'business.save')} onPress={() => void save()} disabled={!canSave} loading={saving} />
        </View>
    );
}
