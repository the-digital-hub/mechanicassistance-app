import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { CreditCard } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Dimensions, Keyboard, Platform, ScrollView, View } from 'react-native';

import { DetailsStep, locksmithEyebrow, PlaceStep, ReviewStep, SituationStep } from '@/components/locksmith/Steps';
import { VehicleStep } from '@/components/scheduled/Steps';
import { Footer, Note, SC, StepHead, WizardHeader } from '@/components/scheduled/ui';
import { WhenSection } from '@/components/towing/Steps';
import { ConfirmationModal } from '@/components/ui/ConfirmationModal';
import { KeyboardAwareScrollView } from '@/components/ui/KeyboardAwareScrollView';
import { vehicleLine } from '@/components/ui/VehicleTitle';
import { useAppointments } from '@/context/AppointmentsContext';
import { useUser } from '@/context/UserContext';
import { addressesForRole } from '@/lib/address';
import { ApiError } from '@/lib/api/types';
import { assistanceDAO } from '@/lib/dao/AssistanceDAO';
import { vehicleDAO } from '@/lib/dao/VehicleDAO';
import type { Vehicle } from '@/lib/dao/interfaces';
import {
    buildLocksmithPayload,
    clearDraft,
    emptyDraft,
    firstIncompleteStep,
    hasProgress,
    loadDraft,
    LOCKSMITH_STEPS,
    MAX_LOCKSMITH_PHOTOS,
    OWNERSHIP_PROOF_NOTE,
    saveDraft,
    stepIsValid,
    type LocksmithDraft,
} from '@/lib/locksmith/draft';
import type { Attachment, PendingAttachment } from '@/lib/media/attachments';
import { apiErrorCode, isPaymentMethodRequired, RETURN_TO_BACK } from '@/lib/payments/cardRequired';
import { usePaymentChoice } from '@/lib/payments/usePaymentChoice';
import { asAppRole } from '@/lib/roles/activeRole';
import { dateFromKey, formatMinutes, isSameDay, parseMileage } from '@/lib/scheduled/draft';
import { appAlert } from '@/lib/ui/appAlert';

/**
 * Locksmith, vehicle owner: one screen, six steps (vehicle, when, situation and safety check, where the vehicle is, details and proof
 * of ownership, review). It sends the request and goes on to the quotes screen. Nothing is charged here: the owner authorizes the
 * payment when picking a locksmith's quote.
 */
export default function LocksmithRequestScreen() {
    const router = useRouter();
    const { entry, vehicleId: wantedVehicleId } = useLocalSearchParams<{ entry?: string; vehicleId?: string }>();
    const { t, i18n } = useTranslation();
    const { user } = useUser();
    const { refresh: refreshAppointments } = useAppointments();
    // Not charged now; the default card (if any) is attached so the quote can be paid later.
    const { selectedId: paymentMethodId } = usePaymentChoice(null);
    const scope = user?.id ? `user:${user.id}` : undefined;

    const [draft, setDraft] = useState<LocksmithDraft>(emptyDraft);
    const [draftReady, setDraftReady] = useState(false);
    const [loadedFor, setLoadedFor] = useState<{ entry?: string } | null>(null);
    const [restored, setRestored] = useState(false);
    const [photos, setPhotos] = useState<PendingAttachment[]>([]);
    const [proof, setProof] = useState<PendingAttachment | null>(null);
    const [vehicles, setVehicles] = useState<Vehicle[]>([]);
    const [vehiclesLoading, setVehiclesLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const [uploadLabel, setUploadLabel] = useState('');
    const [cardRequired, setCardRequired] = useState(false);
    const scrollRef = useRef<ScrollView>(null);
    // Room under the content while the keyboard is up, so the field being typed in can scroll up above it.
    const [keyboardOpen, setKeyboardOpen] = useState(false);
    const keyboardHeight = useRef(0);
    const pendingField = useRef<View | null>(null);

    // Scrolls so the field being typed in sits just above the keyboard (the address search opens its suggestions upward).
    const revealField = useCallback(() => {
        const field = pendingField.current;
        const scroll = scrollRef.current as unknown as { measureInWindow?: (cb: (x: number, y: number, w: number, h: number) => void) => void; getInnerViewRef?: () => unknown } | null;
        const inner = scroll?.getInnerViewRef?.();
        if (!field || !scroll?.measureInWindow || !inner || keyboardHeight.current <= 0) return;
        scroll.measureInWindow((_x, sy, _w, sh) => {
            const visibleBottom = Math.min(sy + sh, Dimensions.get('window').height - keyboardHeight.current);
            field.measureLayout(
                inner as never,
                (_lx, ly, _lw, lh) => scrollRef.current?.scrollTo({ y: Math.max(0, ly + lh + 12 - (visibleBottom - sy)), animated: true }),
                () => {},
            );
        });
    }, []);
    const onFieldFocus = useCallback(
        (field: View | null) => {
            pendingField.current = field;
            setTimeout(revealField, 120);
        },
        [revealField],
    );

    useEffect(() => {
        const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', (e) => {
            keyboardHeight.current = e.endCoordinates.height;
            setKeyboardOpen(true);
            setTimeout(revealField, 250);
        });
        const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => {
            keyboardHeight.current = 0;
            pendingField.current = null;
            setKeyboardOpen(false);
        });
        return () => {
            show.remove();
            hide.remove();
        };
    }, [revealField]);
    const now = new Date();

    const patch = useCallback((p: Partial<LocksmithDraft>) => setDraft((d) => ({ ...d, ...p })), []);

    // ── Restore the saved draft once the account is known ──
    useEffect(() => {
        if (!scope) return;
        let alive = true;
        setDraftReady(false);
        loadDraft(scope).then((saved) => {
            if (!alive) return;
            if (saved && hasProgress(saved)) {
                setDraft(saved);
                setRestored(true);
            }
            setDraftReady(true);
            setLoadedFor({ entry });
        });
        return () => {
            alive = false;
        };
    }, [scope, entry]);

    // ── Opened from a vehicle's own screen: choose it (once per attempt) ──
    const appliedFor = useRef<string | undefined>(undefined);
    useEffect(() => {
        if (!wantedVehicleId || !loadedFor || loadedFor.entry !== entry || vehicles.length === 0 || appliedFor.current === entry) return;
        const v = vehicles.find((x) => x.id === wantedVehicleId);
        if (!v) return;
        appliedFor.current = entry;
        patch({ vehicleId: v.id ?? null, vehicleName: vehicleLine(v), mileage: v.mileage != null ? String(v.mileage) : '' });
    }, [wantedVehicleId, entry, loadedFor, vehicles, patch]);

    // ── Save every change ──
    useEffect(() => {
        if (!scope || !draftReady) return;
        const timer = setTimeout(() => void saveDraft(scope, draft), 400);
        return () => clearTimeout(timer);
    }, [draft, scope, draftReady]);

    // ── Vehicles: on focus, so one added through "Add a vehicle" shows when the owner comes back ──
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

    const addresses = addressesForRole(user?.addresses, asAppRole(user?.role));

    const goTo = useCallback(
        (step: number) => {
            patch({ step });
            scrollRef.current?.scrollTo({ y: 0, animated: false });
        },
        [patch],
    );

    const handleBack = () => {
        if (draft.step > 1) goTo(draft.step - 1);
        else router.back();
    };

    const startOver = () => {
        if (scope) void clearDraft(scope);
        setDraft(emptyDraft());
        setPhotos([]);
        setProof(null);
        setRestored(false);
    };

    // ── Step 1 ──
    const pickVehicle = (v: Vehicle) =>
        draft.vehicleId && draft.vehicleId === v.id
            ? patch({ vehicleId: null, vehicleName: '', mileage: '' })
            : patch({ vehicleId: v.id ?? null, vehicleName: vehicleLine(v), mileage: v.mileage != null ? String(v.mileage) : '' });

    // ── Step 5: photos of the lock, and the proof of ownership ──
    const pick = async (source: 'camera' | 'library', room: number): Promise<PendingAttachment[]> => {
        if (room <= 0) return [];
        let result: ImagePicker.ImagePickerResult;
        try {
            if (source === 'library') {
                result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: room > 1, selectionLimit: room, quality: 0.6 });
            } else {
                const permission = await ImagePicker.requestCameraPermissionsAsync();
                if (!permission.granted) {
                    appAlert(t('requestAssistance.vehicleDocumentation.cameraPermissionTitle'), t('requestAssistance.vehicleDocumentation.cameraPermissionMessage'));
                    return [];
                }
                result = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.6 });
            }
        } catch (error) {
            console.warn('[locksmith] picker failed', error);
            appAlert(t('requestAssistance.vehicleDocumentation.pickerErrorTitle'), t('requestAssistance.vehicleDocumentation.pickerErrorMessage'));
            return [];
        }
        if (result.canceled) return [];
        return result.assets.slice(0, room).map((asset) => ({ uri: asset.uri, type: 'photo' as const }));
    };
    const addPhoto = async (source: 'camera' | 'library') => {
        const added = await pick(source, MAX_LOCKSMITH_PHOTOS - photos.length);
        if (added.length > 0) setPhotos((prev) => [...prev, ...added]);
    };
    const addProof = async (source: 'camera' | 'library') => {
        const [added] = await pick(source, 1);
        if (added) {
            setProof({ ...added, note: OWNERSHIP_PROOF_NOTE });
            // Sending a document is saying it can be shown: the confirmation follows.
            patch({ proofConfirmed: true });
        }
    };

    // ── Send ──
    const publish = async () => {
        if (submitting || !user?.id) return;
        const missing = firstIncompleteStep(draft);
        if (missing) {
            goTo(missing);
            return;
        }
        setSubmitting(true);
        try {
            const uploaded: Attachment[] = [];
            const total = photos.length + (proof ? 1 : 0);
            for (let i = 0; i < photos.length; i++) {
                setUploadLabel(t('locksmith.review.uploading', { current: i + 1, total }));
                uploaded.push({ url: await assistanceDAO.uploadPhoto(photos[i].uri), type: 'photo' });
            }
            if (proof) {
                setUploadLabel(t('locksmith.review.uploading', { current: total, total }));
                uploaded.push({ url: await assistanceDAO.uploadPhoto(proof.uri), type: 'photo', note: OWNERSHIP_PROOF_NOTE });
            }
            setUploadLabel('');
            const created = await assistanceDAO.create(
                buildLocksmithPayload({ draft, userId: user.id, photos: uploaded, paymentMethodId, title: t('locksmith.requestTitle') }),
            );
            // Keep the vehicle's last known reading current. A failed PATCH must not undo a sent request.
            const mileage = parseMileage(draft.mileage);
            const vehicle = vehicles.find((v) => v.id === draft.vehicleId);
            if (vehicle?.id && mileage !== undefined && mileage !== vehicle.mileage) {
                vehicleDAO.update(vehicle.id, { mileage }).catch((error) => console.warn('Failed to update vehicle mileage', error));
            }
            if (scope) await clearDraft(scope);
            void refreshAppointments();
            router.replace({ pathname: '/request-assistance/locksmith-offers' as never, params: { requestId: created.id } });
        } catch (error) {
            setUploadLabel('');
            if (isPaymentMethodRequired(error)) {
                setCardRequired(true);
                return;
            }
            const code = apiErrorCode(error);
            if (error instanceof ApiError && error.statusCode === 402 && code === 'outstanding_balance') {
                appAlert(t('towing.errors.balanceTitle'), t('towing.errors.balanceMessage'));
            } else if (error instanceof ApiError && error.statusCode === 401) {
                appAlert(t('towing.errors.sessionExpiredTitle'), t('towing.errors.sessionExpiredMessage'));
            } else {
                console.error('Failed to send the locksmith request', error);
                appAlert(t('towing.errors.sendFailedTitle'), t('towing.errors.sendFailedMessage'));
            }
        } finally {
            setSubmitting(false);
        }
    };

    const step = draft.step;
    const valid = stepIsValid(step, draft, now);
    const isReview = step === LOCKSMITH_STEPS;

    const whenText =
        draft.modality === 'immediate'
            ? t('locksmith.when.now')
            : `${draft.date ? dateFromKey(draft.date).toLocaleDateString(i18n.language, { weekday: 'short', month: 'short', day: 'numeric' }) : '—'}${draft.date && isSameDay(draft.date, now) ? ` (${t('locksmith.when.today')})` : ''}${draft.timeMin != null ? `\n${formatMinutes(draft.timeMin)}` : ''}`;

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
            <WizardHeader title={t('locksmith.title')} onBack={handleBack} />
            <View className="flex-1">
                <KeyboardAwareScrollView
                    ref={scrollRef}
                    className="flex-1"
                    keyboardShouldPersistTaps="handled"
                    focusScroll={false}
                    contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 30, paddingBottom: keyboardOpen ? 380 : 28, gap: 20 }}>
                    {restored ? (
                        <Note tone="blue" title={t('locksmith.draftRestored')} onPress={startOver} testID="locksmith-start-over">{t('locksmith.startOverHint')}</Note>
                    ) : null}

                    {step === 1 ? (
                        <VehicleStep
                            draft={draft}
                            patch={patch}
                            vehicles={vehicles}
                            loading={vehiclesLoading}
                            onPick={pickVehicle}
                            onAddVehicle={() => router.push({ pathname: '/(tabs)/vehicles', params: { add: '1' } })}
                            head={{ eyebrow: locksmithEyebrow(t, 1, 'vehicle'), title: t('locksmith.vehicle.title'), sub: t('locksmith.vehicle.sub') }}
                        />
                    ) : null}
                    {step === 2 ? (
                        <View style={{ gap: 20 }}>
                            <StepHead eyebrow={locksmithEyebrow(t, 2, 'when')} title={t('locksmith.when.title')} />
                            <WhenSection draft={draft} patch={patch} now={now} ns="locksmith.when" />
                        </View>
                    ) : null}
                    {step === 3 ? <SituationStep draft={draft} patch={patch} /> : null}
                    {step === 4 ? <PlaceStep draft={draft} patch={patch} addresses={addresses} onFieldFocus={onFieldFocus} /> : null}
                    {step === 5 ? (
                        <DetailsStep
                            draft={draft}
                            patch={patch}
                            photos={photos}
                            proof={proof}
                            onAddPhoto={addPhoto}
                            onRemovePhoto={(i) => setPhotos((prev) => prev.filter((_, idx) => idx !== i))}
                            onAddProof={addProof}
                            onRemoveProof={() => setProof(null)}
                            onFieldFocus={onFieldFocus}
                        />
                    ) : null}
                    {step === 6 ? <ReviewStep draft={draft} photoCount={photos.length} hasProof={!!proof} whenText={whenText} goTo={goTo} /> : null}
                </KeyboardAwareScrollView>
            </View>

            <Footer
                label={isReview ? (submitting ? uploadLabel || t('locksmith.review.sending') : t('locksmith.review.send')) : t('locksmith.next')}
                disabled={!valid}
                loading={submitting}
                tone={isReview ? 'confirm' : 'primary'}
                onPress={isReview ? publish : () => goTo(step + 1)}
            />
        </View>
    );
}
