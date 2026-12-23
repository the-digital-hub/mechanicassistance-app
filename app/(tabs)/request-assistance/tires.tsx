import * as ImagePicker from 'expo-image-picker';
import { Redirect, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { CreditCard } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, ScrollView, Text, TouchableOpacity, View } from 'react-native';

import { AvailabilityStep, LocationStep, SentStep, VehicleStep } from '@/components/scheduled/Steps';
import { Footer, Note, SC, WizardHeader } from '@/components/scheduled/ui';
import { TireDetailsStep, TireReviewStep, TireServicesStep, useTireEyebrow } from '@/components/tires/TireSteps';
import { ConfirmationModal } from '@/components/ui/ConfirmationModal';
import { vehicleLine } from '@/components/ui/VehicleTitle';
import { useAppointments } from '@/context/AppointmentsContext';
import { useUser } from '@/context/UserContext';
import { addressesForRole } from '@/lib/address';
import { ApiError } from '@/lib/api/types';
import { assistanceDAO } from '@/lib/dao/AssistanceDAO';
import type { AssistanceRequest, Vehicle } from '@/lib/dao/interfaces';
import { vehicleDAO } from '@/lib/dao/VehicleDAO';
import type { Attachment, PendingAttachment } from '@/lib/media/attachments';
import { isPaymentMethodRequired, RETURN_TO_BACK } from '@/lib/payments/cardRequired';
import { usePaymentChoice } from '@/lib/payments/usePaymentChoice';
import { asAppRole } from '@/lib/roles/activeRole';
import { MAX_PHOTO_BYTES, MAX_VIDEO_BYTES, modesFor, parseMileage, vehicleText, windowText } from '@/lib/scheduled/draft';
import { tireServices } from '@/lib/tires/catalog';
import {
    buildTirePayload,
    clearTireDraft,
    emptyTireDraft,
    firstIncompleteTireStep,
    loadTireDraft,
    saveTireDraft,
    TIRE_MAX_EVIDENCE,
    TIRE_STEPS,
    tireStepIsValid,
    type TireDraft,
} from '@/lib/tires/draft';
import { TIRE_CENTER_ENABLED } from '@/lib/tires/flag';
import { useRequestPlace } from '@/lib/tires/useRequestPlace';
import { appAlert } from '@/lib/ui/appAlert';

export default function TireCenterRequestRoute() {
    // A link can reach the route even when nothing in the app offers it.
    return TIRE_CENTER_ENABLED ? <TireCenterRequest /> : <Redirect href={'/request-assistance' as never} />;
}

/**
 * Tire Center, vehicle owner: the Repair Shop request (vehicle, services, location and radius,
 * availability, quotes) with a tire step in between. Scheduled service only.
 */
function TireCenterRequest() {
    const router = useRouter();
    const { entry } = useLocalSearchParams<{ entry?: string }>();
    const { t } = useTranslation();
    const eyebrow = useTireEyebrow();
    const { user } = useUser();
    const { refresh: refreshAppointments } = useAppointments();
    const { selectedId: paymentMethodId } = usePaymentChoice(null);
    const scope = user?.id ? `user:${user.id}` : undefined;

    const [draft, setDraft] = useState<TireDraft>(emptyTireDraft);
    const [draftReady, setDraftReady] = useState(false);
    const [restored, setRestored] = useState(false);
    const [evidence, setEvidence] = useState<PendingAttachment[]>([]);
    const [vehicles, setVehicles] = useState<Vehicle[]>([]);
    const [vehiclesLoading, setVehiclesLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const [uploadLabel, setUploadLabel] = useState('');
    const [cardRequired, setCardRequired] = useState(false);
    const [sent, setSent] = useState<AssistanceRequest | null>(null);
    const scrollRef = useRef<ScrollView>(null);
    const now = new Date();

    const patch = useCallback((p: Partial<TireDraft>) => setDraft((d) => ({ ...d, ...p })), []);
    const { locating, locationError, pickSavedAddress, useCurrentLocation } = useRequestPlace((location) => patch({ location }));

    const reset = useCallback(() => {
        setDraft(emptyTireDraft());
        setEvidence([]);
        setRestored(false);
    }, []);

    // The tab stack keeps this screen mounted: a new attempt must not land on the last "Request sent".
    const lastEntry = useRef(entry);
    useEffect(() => {
        if (entry === lastEntry.current) return;
        lastEntry.current = entry;
        if (sent) {
            setSent(null);
            reset();
        }
    }, [entry, sent, reset]);

    useEffect(() => {
        if (!scope) return;
        let alive = true;
        setDraftReady(false);
        loadTireDraft(scope).then((saved) => {
            if (!alive) return;
            if (saved && (saved.step > 1 || saved.vehicleId)) {
                setDraft(saved);
                setRestored(true);
            }
            setDraftReady(true);
        });
        return () => {
            alive = false;
        };
    }, [scope]);

    useEffect(() => {
        if (!scope || !draftReady || sent) return;
        const timer = setTimeout(() => void saveTireDraft(scope, draft), 400);
        return () => clearTimeout(timer);
    }, [draft, scope, draftReady, sent]);

    useFocusEffect(
        useCallback(() => {
            if (!user?.id) return;
            let alive = true;
            vehicleDAO
                .getByUser(user.id)
                .then((list) => alive && setVehicles(list))
                .catch((error) => console.error('Failed to load vehicles', error))
                .finally(() => alive && setVehiclesLoading(false));
            return () => {
                alive = false;
            };
        }, [user?.id]),
    );

    const pickVehicle = (v: Vehicle) =>
        draft.vehicleId && draft.vehicleId === v.id
            ? patch({ vehicleId: null, vehicleName: '', mileage: '', frontSize: '', rearSize: '' })
            : patch({
                  vehicleId: v.id ?? null,
                  vehicleName: vehicleLine(v),
                  mileage: v.mileage != null ? String(v.mileage) : '',
                  // For this request only: editing them never writes back to the vehicle.
                  frontSize: v.frontTires ?? '',
                  rearSize: v.rearTires ?? '',
              });

    const addEvidence = async (source: 'photo' | 'video' | 'library') => {
        const room = TIRE_MAX_EVIDENCE - evidence.length;
        if (room <= 0) return;
        let result: ImagePicker.ImagePickerResult;
        try {
            if (source === 'library') {
                result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images', 'videos'], allowsMultipleSelection: true, selectionLimit: room, quality: 0.6 });
            } else {
                const permission = await ImagePicker.requestCameraPermissionsAsync();
                if (!permission.granted) {
                    appAlert(t('requestAssistance.vehicleDocumentation.cameraPermissionTitle'), t('requestAssistance.vehicleDocumentation.cameraPermissionMessage'));
                    return;
                }
                result = await ImagePicker.launchCameraAsync(
                    source === 'photo' ? { mediaTypes: ['images'], quality: 0.6 } : { mediaTypes: ['videos'], videoMaxDuration: 60, quality: 0.5 },
                );
            }
        } catch (error) {
            console.warn('[tires] picker failed', error);
            appAlert(t('requestAssistance.vehicleDocumentation.pickerErrorTitle'), t('requestAssistance.vehicleDocumentation.pickerErrorMessage'));
            return;
        }
        if (result.canceled) return;
        const picked = result.assets.slice(0, room);
        const fits = picked.filter((a) => a.fileSize === undefined || a.fileSize <= (a.type === 'video' ? MAX_VIDEO_BYTES : MAX_PHOTO_BYTES));
        setEvidence((prev) => [...prev, ...fits.map((a): PendingAttachment => ({ uri: a.uri, type: a.type === 'video' ? 'video' : 'photo' }))]);
        if (fits.length < picked.length) appAlert(t('scheduled.availability.tooBig'));
    };

    const goTo = (step: number) => {
        patch({ step });
        scrollRef.current?.scrollTo({ y: 0, animated: false });
    };

    const publish = async () => {
        if (submitting || !user?.id) return;
        const missing = firstIncompleteTireStep(draft);
        if (missing) {
            goTo(missing);
            return;
        }
        setSubmitting(true);
        try {
            const uploaded: Attachment[] = [];
            for (let i = 0; i < evidence.length; i++) {
                setUploadLabel(t('scheduled.review.uploading', { current: i + 1, total: evidence.length }));
                const file = evidence[i];
                const url = file.type === 'video' ? await assistanceDAO.uploadVideo(file.uri) : await assistanceDAO.uploadPhoto(file.uri);
                uploaded.push({ url, type: file.type });
            }
            setUploadLabel('');

            const vehicle = vehicles.find((v) => v.id === draft.vehicleId);
            const created = await assistanceDAO.create(
                buildTirePayload({
                    draft,
                    userId: user.id,
                    // English names: it is the title providers read.
                    serviceNames: draft.services.map((code) => t(`tires.catalog.${code}`, { lng: 'en' })),
                    photos: uploaded,
                    paymentMethodId,
                }),
            );

            const mileage = parseMileage(draft.mileage);
            if (vehicle?.id && mileage !== undefined && mileage !== vehicle.mileage) {
                vehicleDAO.update(vehicle.id, { mileage }).catch((error) => console.warn('Failed to update vehicle mileage', error));
            }
            if (scope) await clearTireDraft(scope);
            void refreshAppointments();
            setSent(created);
        } catch (error) {
            setUploadLabel('');
            if (isPaymentMethodRequired(error)) {
                setCardRequired(true);
            } else if (error instanceof ApiError && error.statusCode === 401) {
                appAlert(t('scheduled.errors.sessionExpiredTitle'), t('scheduled.errors.sessionExpiredMessage'));
            } else if (error instanceof ApiError && error.statusCode >= 400 && error.statusCode < 500) {
                // The backend refused it: most likely it does not take Tire Center yet.
                appAlert(t('tires.errors.unavailableTitle'), t('tires.errors.unavailableMessage'));
            } else {
                console.error('Failed to publish the tire request', error);
                appAlert(t('scheduled.errors.publishFailedTitle'), t('scheduled.errors.publishFailedMessage'));
            }
        } finally {
            setSubmitting(false);
        }
    };

    if (sent) {
        return (
            <View className="flex-1" style={{ backgroundColor: SC.page }}>
                <WizardHeader title={t('tires.title')} />
                <SentStep
                    refCode={sent.refCode}
                    vehicle={vehicleText(draft.vehicleName, draft.mileage)}
                    when={windowText(draft, now, t('scheduled.review.today'))}
                    service={t('tires.title')}
                    body={t('tires.sent.body')}
                    onView={() => router.replace({ pathname: '/request-assistance/scheduled-offers', params: { requestId: sent.id } })}
                />
            </View>
        );
    }

    const step = draft.step;
    const valid = tireStepIsValid(step, draft, now);
    const isReview = step === TIRE_STEPS;

    return (
        <View className="flex-1" style={{ backgroundColor: SC.page }}>
            <ConfirmationModal
                visible={cardRequired}
                title={t('requestAssistance.cardRequired.title')}
                message={t('requestAssistance.cardRequired.message')}
                icon={CreditCard}
                iconColor="#0047AB"
                confirmText={t('requestAssistance.cardRequired.confirm')}
                cancelText={t('requestAssistance.cardRequired.cancel')}
                onConfirm={() => {
                    setCardRequired(false);
                    router.push({ pathname: '/payment-cards', params: { returnTo: RETURN_TO_BACK } });
                }}
                onClose={() => setCardRequired(false)}
            />
            <WizardHeader title={t('tires.title')} onBack={() => (step > 1 ? goTo(step - 1) : router.back())} />
            <KeyboardAvoidingView className="flex-1" behavior="padding">
                <ScrollView
                    ref={scrollRef}
                    className="flex-1"
                    keyboardShouldPersistTaps="handled"
                    contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 30, paddingBottom: 28, gap: 20 }}
                >
                    {restored ? (
                        <View style={{ gap: 10 }}>
                            <Note tone="blue">{t('scheduled.draftRestored')}</Note>
                            <TouchableOpacity
                                onPress={() => {
                                    if (scope) void clearTireDraft(scope);
                                    reset();
                                }}
                                accessibilityRole="button"
                                hitSlop={8}
                                style={{ alignSelf: 'flex-end' }}
                            >
                                <Text className="font-outfit-bold" style={{ fontSize: 13, color: SC.blue }}>{t('scheduled.startOver')}</Text>
                            </TouchableOpacity>
                        </View>
                    ) : null}

                    {step === 1 ? (
                        <VehicleStep
                            draft={draft}
                            patch={patch}
                            vehicles={vehicles}
                            loading={vehiclesLoading}
                            onPick={pickVehicle}
                            onAddVehicle={() => router.push({ pathname: '/(tabs)/vehicles', params: { add: '1' } })}
                            head={{ eyebrow: eyebrow(1), title: t('scheduled.vehicle.title'), sub: t('scheduled.vehicle.sub') }}
                        />
                    ) : null}
                    {step === 2 ? <TireServicesStep draft={draft} patch={patch} /> : null}
                    {step === 3 ? (
                        <TireDetailsStep
                            draft={draft}
                            patch={patch}
                            onTowing={() => router.push({ pathname: '/request-assistance/towing' as never, params: { type: 'towing', entry: String(Date.now()) } })}
                        />
                    ) : null}
                    {step === 4 ? (
                        <LocationStep
                            draft={draft}
                            patch={patch}
                            addresses={addressesForRole(user?.addresses, asAppRole(user?.role))}
                            onPickSaved={pickSavedAddress}
                            onUseCurrent={useCurrentLocation}
                            onAddAddress={() => router.push('/(tabs)/addresses')}
                            busy={locating}
                            error={locationError}
                            fit={modesFor(tireServices(draft.services).map((s) => ({ name: t(`tires.catalog.${s.code}`), availableModes: s.availableModes })))}
                            copy={{
                                eyebrow: eyebrow(4),
                                title: 'tires.location.title',
                                sub: 'tires.location.sub',
                                modeOnsite: 'tires.location.modeOnsite',
                                modeOnsiteSub: 'tires.location.modeOnsiteSub',
                                modeShop: 'tires.location.modeShop',
                                modeShopSub: 'tires.location.modeShopSub',
                                needsShop: 'tires.location.needsShop',
                                needsHome: 'tires.location.needsHome',
                                noCommonMode: 'tires.location.noCommonMode',
                                searchNear: 'tires.location.searchNear',
                                radiusLook: 'tires.location.radiusLook',
                                shopNote: 'tires.location.shopNote',
                            }}
                        />
                    ) : null}
                    {step === 5 ? (
                        <AvailabilityStep
                            draft={draft}
                            patch={patch}
                            evidence={evidence}
                            onAddEvidence={addEvidence}
                            onRemoveEvidence={(i) => setEvidence((prev) => prev.filter((_, idx) => idx !== i))}
                            now={now}
                            maxEvidence={TIRE_MAX_EVIDENCE}
                            copy={{
                                eyebrow: eyebrow(5),
                                sub: 'tires.availability.sub',
                                sameDayBody: 'tires.availability.sameDayBody',
                                windowBody: 'tires.availability.windowBody',
                                detailsSub: 'tires.availability.detailsSub',
                                symptomsPlaceholder: 'tires.availability.symptomsPlaceholder',
                                evidenceHint: 'tires.availability.evidenceHint',
                            }}
                        />
                    ) : null}
                    {step === TIRE_STEPS ? <TireReviewStep draft={draft} photoCount={evidence.length} goTo={goTo} now={now} /> : null}
                </ScrollView>
            </KeyboardAvoidingView>

            <Footer
                label={isReview ? (submitting ? uploadLabel || t('scheduled.review.sending') : t('tires.review.send')) : t('scheduled.next')}
                disabled={!valid}
                loading={submitting}
                tone={isReview ? 'confirm' : 'primary'}
                onPress={isReview ? publish : () => goTo(step + 1)}
            />
        </View>
    );
}
