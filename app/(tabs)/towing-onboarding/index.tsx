import { useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { Building2, CreditCard, FileText, MapPin, ScrollText, ShieldCheck, type LucideIcon } from 'lucide-react-native';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';

import { ChoiceCard, Footer, Note, SC, StepHead, WizardHeader } from '@/components/scheduled/ui';
import { useUser } from '@/context/UserContext';
import { Timeline } from '@/components/ui/RequestSteps';
import { TOWING_FLAGS } from '@/lib/config/towingOnboardingFlags';
import { connectDAO } from '@/lib/dao/ConnectDAO';
import { towingProviderDAO } from '@/lib/dao/TowingProviderDAO';
import { TOWING_OPERATION_ON } from '@/lib/towing/operation';
import { type SetupRowState as RowState, setupRowStates, setupStepKeys } from '@/lib/towing/setupSteps';
import { useTowingOnboarding } from '@/lib/towing/useTowingOnboarding';
import { appAlert } from '@/lib/ui/appAlert';

interface Row {
    key: 'identity' | 'business' | 'insurance' | 'legal' | 'base' | 'payout';
    icon: LucideIcon;
    state: RowState;
    /** What is already on file for this step (the date it was verified, the name, the address), shown in place of the generic line. */
    detail?: string | null;
    onPress?: () => void;
}

const BADGE: Record<RowState, { bg: string; fg: string }> = {
    done: { bg: SC.greenSoft, fg: SC.greenText },
    todo: { bg: SC.blueSoft, fg: SC.blue },
    optional: { bg: SC.borderSoft, fg: SC.muted },
    rejected: { bg: '#FDECEC', fg: '#B03A3A' },
    expired: { bg: '#FDECEC', fg: '#B03A3A' },
    expiringSoon: { bg: SC.amberSoft, fg: SC.amberText },
    pending: { bg: SC.amberSoft, fg: SC.amberText },
};

/**
 * The compliance centre (TOW-ONB-14): the tow provider's setup in one place. The stage and every row come from the server's state through
 * the engine, so coming back to it always lands where the provider really is. No amounts, ids or internal codes are ever shown.
 */
export default function TowingOnboardingScreen() {
    const router = useRouter();
    const { t, i18n } = useTranslation();
    const { updateUser } = useUser();
    const { snapshot, summary, loading, failed, reload } = useTowingOnboarding();
    const [submitting, setSubmitting] = useState(false);

    const orgId = snapshot?.organization?.id ?? null;
    // The same reading of every step as the profile's setup group.
    const states = setupRowStates(snapshot, summary);
    const legal = snapshot?.legalPolicies;
    const verifiedAt = snapshot?.kyc.verifiedAt;
    const verifiedDetail = summary.stepCompletion[1] && verifiedAt && !Number.isNaN(new Date(verifiedAt).getTime())
        ? t('towingOnboarding.verifiedOn', { date: new Date(verifiedAt).toLocaleDateString(i18n.language, { year: 'numeric', month: 'long', day: 'numeric' }) })
        : null;

    const rows: Row[] = [
        { key: 'identity', icon: ShieldCheck, state: states.identity ?? 'todo', detail: verifiedDetail, onPress: () => router.push({ pathname: '/verify-identity', params: { from: 'towing' } } as never) },
        { key: 'business', icon: Building2, state: states.business ?? 'todo', detail: summary.stepCompletion[2] ? snapshot?.organization?.name : null, onPress: () => router.push('/towing-onboarding/business' as never) },
        { key: 'base', icon: MapPin, state: states.base ?? 'todo', detail: snapshot?.branches?.[0]?.address, onPress: orgId ? () => router.push('/towing-onboarding/base' as never) : undefined },
        { key: 'insurance', icon: FileText, state: states.insurance ?? 'todo', onPress: () => router.push('/towing-onboarding/insurance' as never) },
        ...(legal?.available && legal.itemCount > 0
            ? [{ key: 'legal' as const, icon: ScrollText, state: (states.legal ?? 'done') as RowState, onPress: () => router.push('/(tabs)/privacy' as never) }]
            : []),
        ...(TOWING_FLAGS.PAYOUT_SETUP
            ? [{ key: 'payout' as const, icon: CreditCard, state: (states.payout ?? 'optional') as RowState, onPress: () => void openPayout() }]
            : []),
    ];

    async function openPayout() {
        try {
            const { url } = await connectDAO.onboardingLink();
            await WebBrowser.openBrowserAsync(url);
            await reload();
        } catch {
            appAlert(t('towingOnboarding.submitFailedTitle'), t('towingOnboarding.submitFailed'));
        }
    }

    // Opening the tow dashboard is the person's own choice (the tow mode of the profile's role sheet); nothing sends them there.
    async function goToDashboard() {
        await updateUser({ towMode: true }, false);
        router.replace('/(tabs)/dashboard' as never);
    }

    async function submit() {
        if (!orgId) return;
        setSubmitting(true);
        try {
            await towingProviderDAO.completeOnboarding(orgId);
            await reload();
        } catch {
            appAlert(t('towingOnboarding.submitFailedTitle'), t('towingOnboarding.submitFailed'));
        } finally {
            setSubmitting(false);
        }
    }

    const submitted = !!snapshot?.organization?.onboardingCompletedAt;
    // The pill names the step still to do ("STEP 4 · INSURANCE"), as in the request wizards; with nothing left to do it is the plain label.
    // A step already sent and waiting on review ('pending') or about to lapse has nothing left for the provider to do, so it does not hold the
    // flow: the next step that needs them is the current one, and with none left the last step is.
    const waiting: RowState[] = ['done', 'optional', 'pending', 'expiringSoon'];
    const firstOpen = rows.findIndex((row) => !waiting.includes(row.state));
    const currentIndex = firstOpen === -1 ? Math.max(0, rows.length - 1) : firstOpen;
    const keys = setupStepKeys(snapshot);
    const eyebrow = rows.length > 0 && firstOpen !== -1
        ? t('requestSteps.eyebrow', { n: currentIndex + 1, name: t(`towingOnboarding.steps.${rows[currentIndex].key}.title`) }).toUpperCase()
        : t('towingOnboarding.eyebrow');
    const stage = summary.stage;
    const stageSub = (['registered', 'onboarding_incomplete', 'submitted_for_review', 'compliance_verified'] as const).includes(stage as never)
        ? t(`towingOnboarding.stageSub.${stage}`)
        : undefined;

    return (
        <View className="flex-1" style={{ backgroundColor: SC.page }} testID="towing-onboarding">
            <WizardHeader title={t('towingOnboarding.title')} onBack={() => router.back()} />
            <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 14, paddingBottom: 140, gap: 20 }} showsVerticalScrollIndicator={false}>
                {/* The model of the request wizards: timeline, then the step pill with the title and what it is for. */}
                <Timeline steps={keys.map((key) => ({ key, label: t(`towingOnboarding.steps.${key}.title`) }))} current={firstOpen === -1 ? keys.length : currentIndex} gap={20} flush />
                <StepHead eyebrow={eyebrow} title={t(`towingOnboarding.stage.${stage}`)} sub={stageSub} />

                {failed.length > 0 ? (
                    <Note tone="amber" onPress={() => void reload()} testID="towing-onboarding-load-failed">
                        {t('towingOnboarding.loadFailed')} {t('towingOnboarding.retry')}
                    </Note>
                ) : null}

                {loading && !snapshot ? <ActivityIndicator color={SC.blue} style={{ marginTop: 24 }} /> : (
                    <View style={{ gap: 10 }}>
                        {rows.map((row, i) => <StepRow key={row.key} row={row} current={i === currentIndex && row.state !== 'done'} />)}
                    </View>
                )}
            </ScrollView>

            {submitted ? (
                TOWING_OPERATION_ON ? <Footer label={t('towingDashboard.goToDashboard')} onPress={() => void goToDashboard()} /> : null
            ) : (
                <Footer
                    label={t('towingOnboarding.submit')}
                    onPress={() => void submit()}
                    disabled={!summary.canSubmit}
                    loading={submitting}
                    tone="confirm"
                />
            )}
        </View>
    );
}

function StepRow({ row, current }: { row: Row; current: boolean }) {
    const { t } = useTranslation();
    const badge = BADGE[row.state];
    return (
        <ChoiceCard
            on={current}
            onPress={row.onPress ?? (() => undefined)}
            disabled={!row.onPress}
            icon={row.icon}
            title={t(`towingOnboarding.steps.${row.key}.title`)}
            sub={row.detail || t(`towingOnboarding.steps.${row.key}.sub`)}
            action={
                <View testID={`towing-onboarding-step-${row.key}`} style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: 100, backgroundColor: badge.bg }}>
                    <Text className="font-outfit-bold" style={{ fontSize: 13, color: badge.fg }}>{t(`towingOnboarding.state.${row.state}`)}</Text>
                </View>
            }
        />
    );
}
