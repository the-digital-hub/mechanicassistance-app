import { SkeletonCards } from '@/components/ui/SkeletonCards';
import { Ionicons } from '@expo/vector-icons';
import { useGlobalSearchParams, useRouter } from 'expo-router';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';
import { ActionBar, Body, FlowHeader, OS, PrimaryButton, cardShadow } from '@/components/on-site/ui';
import { ProviderIdentity } from '@/components/reviews/ProviderIdentity';
import { RatingFields } from '@/components/reviews/RatingFields';
import { OWNER_REVIEW_TAGS } from '@/lib/reviews/tags';
import { useAppointments } from '@/context/AppointmentsContext';
import { ApiError } from '@/lib/api/types';
import { assistanceDAO } from '@/lib/dao/AssistanceDAO';
import { reviewDAO } from '@/lib/dao/ReviewDAO';
import { userDAO } from '@/lib/dao/UserDAO';
import { isLocksmithRequest } from '@/lib/locksmith/draft';
import { providerCompanyName } from '@/lib/reviews/providerCompany';
import { isTowingRequest } from '@/lib/towing/offers';
import { appAlert } from '@/lib/ui/appAlert';

// The vehicle owner rates the mechanic after the job. Reached from the
// "Rate your mechanic" push the mechanic sends from their close-out screen, or
// from the card on a completed appointment. One review per appointment.

export default function OwnerReviewScreen() {
    const { id: rawId } = useGlobalSearchParams();
    const id = Array.isArray(rawId) ? rawId[0] : rawId || '';
    const router = useRouter();
    const { t } = useTranslation();
    const k = 'appointments.ownerReview';
    const { getAppointmentById } = useAppointments();
    const appointment = getAppointmentById(id);

    const [loading, setLoading] = React.useState(true);
    const [alreadyReviewed, setAlreadyReviewed] = React.useState(false);
    const [mechanic, setMechanic] = React.useState<{ name: string; photo?: string } | null>(null);
    // The company a tow or locksmith provider did the job on behalf of, shown under the person.
    const [company, setCompany] = React.useState<string | null>(null);
    const [rating, setRating] = React.useState(0);
    const [tags, setTags] = React.useState<string[]>([]);
    const [comment, setComment] = React.useState('');
    const [sending, setSending] = React.useState(false);
    const [done, setDone] = React.useState(false);

    React.useEffect(() => {
        if (!id) return;
        let cancelled = false;
        reviewDAO
            .get(id)
            .then((r) => !cancelled && setAlreadyReviewed(!!r))
            .catch(() => { /* show the form; submitting will tell */ })
            .finally(() => !cancelled && setLoading(false));
        return () => { cancelled = true; };
    }, [id]);

    React.useEffect(() => {
        if (!appointment?.mechanicId) return;
        let cancelled = false;
        userDAO.getPublicProfile(appointment.mechanicId)
            .then((p) => {
                if (cancelled || !p) return;
                const name = [p.name, p.surname].filter(Boolean).join(' ');
                setMechanic({ name: name || t(`${k}.mechanic`), photo: p.profileImage });
            })
            .catch(() => { /* keep the placeholder */ });
        return () => { cancelled = true; };
    }, [appointment?.mechanicId, t]);

    const onBehalf = !!appointment && (isTowingRequest(appointment) || isLocksmithRequest(appointment));
    React.useEffect(() => {
        if (!id || !onBehalf) return;
        let cancelled = false;
        assistanceDAO.getOfferSummary(id)
            .then((summary) => !cancelled && setCompany(providerCompanyName(summary)))
            .catch(() => { /* no company line: the person is shown alone */ });
        return () => { cancelled = true; };
    }, [id, onBehalf]);

    const submit = async () => {
        setSending(true);
        try {
            await reviewDAO.submit(id, rating, comment.trim() || undefined, tags);
            setDone(true);
        } catch (e) {
            if (e instanceof ApiError && e.statusCode === 409) setAlreadyReviewed(true);
            else appAlert(t(`${k}.error`));
        } finally {
            setSending(false);
        }
    };

    const close = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)/appointments'));
    const finished = done || alreadyReviewed;

    return (
        <View className="flex-1" style={{ backgroundColor: OS.page }}>
            <FlowHeader title={t(`${k}.title`)} onBack={close} closeIcon />
            {loading ? (
                <View className="flex-1" style={{ padding: 20 }}><SkeletonCards count={3} /></View>
            ) : finished ? (
                <>
                    <View className="flex-1 items-center justify-center px-8">
                        <View className="items-center justify-center mb-4" style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: OS.greenSoft }}>
                            <Ionicons name="checkmark" size={30} color={OS.green} />
                        </View>
                        <Text className="font-outfit-bold text-xl text-center" style={{ color: OS.text }}>
                            {done ? t(`${k}.thanks`) : t(`${k}.already`)}
                        </Text>
                    </View>
                    <ActionBar>
                        <PrimaryButton label={t('appointments.detail.goBack')} onPress={close} />
                    </ActionBar>
                </>
            ) : (
                <>
                    <Body>
                        <View className="mx-4 mt-4 items-center px-5 py-6" style={cardShadow}>
                            <ProviderIdentity name={mechanic?.name ?? t(`${k}.mechanic`)} photo={mechanic?.photo} company={company} subtitle={t(`${k}.subtitle`)} />
                        </View>

                        <View className="mx-4 mt-3.5 px-4 py-4" style={cardShadow}>
                            <RatingFields
                                rating={rating}
                                onRating={setRating}
                                tags={tags}
                                onTags={setTags}
                                options={OWNER_REVIEW_TAGS.map((tag) => ({ value: tag, label: t(`${k}.tags.${tag}`) }))}
                                tagsTitle={t(`${k}.tagsTitle`)}
                                comment={comment}
                                onComment={setComment}
                                commentPlaceholder={t(`${k}.commentPh`)}
                                testIDPrefix="owner-review"
                            />
                        </View>
                    </Body>
                    <ActionBar>
                        <PrimaryButton
                            label={sending ? '…' : t(`${k}.submit`)}
                            onPress={() => void submit()}
                            disabled={!rating || sending}
                            testID="owner-review-submit"
                        />
                    </ActionBar>
                </>
            )}
        </View>
    );
}
