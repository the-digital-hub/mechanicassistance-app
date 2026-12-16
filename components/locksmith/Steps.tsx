import { Camera, Car, Check, CircleHelp, Clock, Copy, DoorClosed, FileText, ImageIcon, IdCard, Key, KeyRound, KeySquare, Lock, MapPin, Phone, ShieldCheck, TriangleAlert, X, Zap } from 'lucide-react-native';
import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Image, Linking, Text, TouchableOpacity, View } from 'react-native';
import type { LucideIcon } from 'lucide-react-native';

import { LocationMapPicker } from '@/components/location/LocationMapPicker';
import { ReviewRow } from '@/components/scheduled/Steps';
import { CARD_STYLE, ChoiceCard, Note, SC, StepHead, TextField } from '@/components/scheduled/ui';
import type { Address, LocksmithSituation } from '@/lib/dao/interfaces';
import { LIFE_RISK_SITUATIONS, LOCKSMITH_SITUATIONS, LOCKSMITH_STEPS, MAX_LOCKSMITH_PHOTOS, type LocksmithDraft } from '@/lib/locksmith/draft';
import type { PendingAttachment } from '@/lib/media/attachments';
import { TYPE } from '@/lib/ui/type';

type Patch = (p: Partial<LocksmithDraft>) => void;

type StepKey = 'vehicle' | 'when' | 'situation' | 'place' | 'details' | 'review';

/** "STEP 3 · SITUATION", like the badges of the other requests. */
export function locksmithEyebrow(t: (key: string, options?: Record<string, unknown>) => string, n: number, key: StepKey): string {
    return t('requestSteps.eyebrow', { n, total: LOCKSMITH_STEPS, name: t(`locksmith.${key}.eyebrow`) }).toUpperCase();
}

/** One icon per situation, so the list reads at a glance. */
const SITUATION_ICONS: Record<LocksmithSituation, LucideIcon> = {
    locked_inside: Lock,
    all_keys_lost: KeySquare,
    key_not_working: Key,
    broken_stuck_key: KeyRound,
    door_trunk_stuck: DoorClosed,
    copy_replacement: Copy,
    other: CircleHelp,
};

// ───────────── Step 3 · what happened, and the safety check ─────────────

export function SituationStep({ draft, patch }: { draft: LocksmithDraft; patch: Patch }) {
    const { t } = useTranslation();
    const risky = !!draft.situation && LIFE_RISK_SITUATIONS.includes(draft.situation);
    const answer = (value: boolean) => patch({ lifeRisk: value });
    return (
        <View style={{ gap: 18 }}>
            <StepHead eyebrow={locksmithEyebrow(t, 3, 'situation')} title={t('locksmith.situation.title')} sub={t('locksmith.situation.sub')} />
            <View style={{ gap: 12 }}>
                {LOCKSMITH_SITUATIONS.map((key) => (
                    <ChoiceCard
                        key={key}
                        on={draft.situation === key}
                        // Another situation is another safety question: the answer is asked again.
                        onPress={() => patch({ situation: key, lifeRisk: LIFE_RISK_SITUATIONS.includes(key) ? null : false })}
                        icon={SITUATION_ICONS[key]}
                        title={t(`locksmith.situation.options.${key}.title`)}
                        sub={t(`locksmith.situation.options.${key}.sub`)}
                    />
                ))}
            </View>

            {risky ? (
                <View style={{ ...CARD_STYLE, padding: 16, gap: 14, borderWidth: 1.5, borderColor: draft.lifeRisk === true ? '#F5B5B5' : SC.borderSoft }} testID="locksmith-safety">
                    <View className="flex-row items-center" style={{ gap: 12 }}>
                        <View className="items-center justify-center" style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: '#FDECEC' }}>
                            <TriangleAlert size={22} color="#C62828" />
                        </View>
                        <View className="flex-1">
                            <Text className="font-outfit-bold" style={{ ...TYPE.option, color: SC.text }}>{t('locksmith.situation.safety.q')}</Text>
                            <Text className="font-outfit-regular" style={{ ...TYPE.helper, color: SC.muted, marginTop: 2 }}>{t('locksmith.situation.safety.hint')}</Text>
                        </View>
                    </View>
                    <View className="flex-row" style={{ gap: 10 }}>
                        {([[true, t('locksmith.yes')], [false, t('locksmith.no')]] as const).map(([option, label]) => {
                            const on = draft.lifeRisk === option;
                            return (
                                <TouchableOpacity
                                    key={String(option)}
                                    onPress={() => answer(option)}
                                    activeOpacity={0.85}
                                    accessibilityRole="button"
                                    accessibilityState={{ selected: on }}
                                    className="flex-1 items-center justify-center"
                                    style={{ minHeight: 48, borderRadius: 14, backgroundColor: on ? (option ? '#C62828' : SC.blue) : '#E6EAF2' }}
                                >
                                    <Text className="font-outfit-bold" style={{ ...TYPE.option, color: on ? '#FFFFFF' : '#4A5470' }}>{label}</Text>
                                </TouchableOpacity>
                            );
                        })}
                    </View>
                    {draft.lifeRisk === true ? (
                        <View style={{ gap: 10 }}>
                            <Note tone="amber" title={t('locksmith.situation.safety.callTitle')}>{t('locksmith.situation.safety.callBody')}</Note>
                            <TouchableOpacity
                                onPress={() => void Linking.openURL('tel:911')}
                                activeOpacity={0.85}
                                accessibilityRole="button"
                                testID="locksmith-call-911"
                                className="flex-row items-center justify-center"
                                style={{ gap: 8, minHeight: 48, borderRadius: 14, backgroundColor: '#C62828' }}
                            >
                                <Phone size={18} color="#FFFFFF" />
                                <Text className="font-outfit-bold" style={{ ...TYPE.option, color: '#FFFFFF' }}>{t('locksmith.situation.safety.call')}</Text>
                            </TouchableOpacity>
                        </View>
                    ) : null}
                </View>
            ) : null}
        </View>
    );
}

// ───────────── Step 4 · where the vehicle is ─────────────

export function PlaceStep({ draft, patch, addresses, onFieldFocus }: { draft: LocksmithDraft; patch: Patch; addresses: Address[]; onFieldFocus?: (field: View | null) => void }) {
    const { t } = useTranslation();
    return (
        <View style={{ gap: 18 }}>
            <StepHead eyebrow={locksmithEyebrow(t, 4, 'place')} title={t('locksmith.place.title')} sub={t('locksmith.place.sub')} />
            {/* The same picker as the immediate request: search, map with a pin, and the saved addresses behind "Change". */}
            <LocationMapPicker value={draft.pickup} onChange={(pickup) => patch({ pickup })} addresses={addresses} onSearchFocus={onFieldFocus} />
            <Note tone="blue">{t('locksmith.place.privacy')}</Note>
        </View>
    );
}

// ───────────── Step 5 · details and proof of ownership ─────────────

export function DetailsStep({
    draft,
    patch,
    photos,
    proof,
    onAddPhoto,
    onRemovePhoto,
    onAddProof,
    onRemoveProof,
    onFieldFocus,
}: {
    draft: LocksmithDraft;
    patch: Patch;
    photos: PendingAttachment[];
    /** The photo of the registration or ID, kept apart from the photos of the lock. */
    proof: PendingAttachment | null;
    onAddPhoto: (source: 'camera' | 'library') => void;
    onRemovePhoto: (index: number) => void;
    onAddProof: (source: 'camera' | 'library') => void;
    onRemoveProof: () => void;
    onFieldFocus?: (field: View | null) => void;
}) {
    const { t } = useTranslation();
    const notesField = useRef<View>(null);
    return (
        <View style={{ gap: 18 }}>
            <StepHead eyebrow={locksmithEyebrow(t, 5, 'details')} title={t('locksmith.details.title')} sub={t('locksmith.details.sub')} />

            {/* Proof of ownership: a locksmith opens a vehicle only for its owner. */}
            <View style={{ ...CARD_STYLE, padding: 16, gap: 14, borderWidth: 1.5, borderColor: draft.proofConfirmed ? '#BFD2FF' : SC.borderSoft }} testID="locksmith-proof">
                <View className="flex-row items-center" style={{ gap: 12 }}>
                    <View className="items-center justify-center" style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: SC.blueSoft }}><IdCard size={22} color={SC.blue} /></View>
                    <View className="flex-1">
                        <Text className="font-outfit-bold" style={{ ...TYPE.option, color: SC.text }}>{t('locksmith.details.proofTitle')}</Text>
                        <Text className="font-outfit-regular" style={{ ...TYPE.helper, color: SC.muted, marginTop: 2 }}>{t('locksmith.details.proofSub')}</Text>
                    </View>
                </View>
                <TouchableOpacity
                    onPress={() => patch({ proofConfirmed: !draft.proofConfirmed })}
                    activeOpacity={0.85}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: draft.proofConfirmed }}
                    testID="locksmith-proof-confirm"
                    className="flex-row items-center"
                    style={{ gap: 12, minHeight: 48, borderRadius: 14, paddingHorizontal: 14, backgroundColor: draft.proofConfirmed ? SC.blueSoft : '#F3F5FA' }}
                >
                    <View className="items-center justify-center" style={{ width: 24, height: 24, borderRadius: 7, backgroundColor: draft.proofConfirmed ? SC.blue : '#FFFFFF', borderWidth: draft.proofConfirmed ? 0 : 1.5, borderColor: '#B7C0D6' }}>
                        {draft.proofConfirmed ? <Check size={15} color="#FFFFFF" strokeWidth={3} /> : null}
                    </View>
                    <Text className="font-outfit-semibold flex-1" style={{ ...TYPE.body, color: SC.text }}>{t('locksmith.details.proofConfirm')}</Text>
                </TouchableOpacity>
                {proof ? (
                    <View className="flex-row items-center" style={{ gap: 12 }}>
                        <View style={{ width: 84, height: 84 }}>
                            <Image source={{ uri: proof.uri }} style={{ width: 84, height: 84, borderRadius: 12 }} />
                            <TouchableOpacity onPress={onRemoveProof} accessibilityRole="button" accessibilityLabel={t('locksmith.details.removePhoto')} hitSlop={6} style={{ position: 'absolute', top: -6, right: -6, width: 24, height: 24, borderRadius: 12, backgroundColor: SC.text, alignItems: 'center', justifyContent: 'center' }}>
                                <X size={14} color="#FFFFFF" strokeWidth={3} />
                            </TouchableOpacity>
                        </View>
                        <Text className="font-outfit-regular flex-1" style={{ ...TYPE.helper, color: SC.muted }}>{t('locksmith.details.proofAdded')}</Text>
                    </View>
                ) : (
                    <View className="flex-row" style={{ gap: 10 }}>
                        {([['camera', Camera, t('locksmith.details.takePhoto')], ['library', ImageIcon, t('locksmith.details.fromLibrary')]] as const).map(([source, Icon, label]) => (
                            <TouchableOpacity key={source} onPress={() => onAddProof(source)} activeOpacity={0.85} accessibilityRole="button" className="flex-1 flex-row items-center justify-center" style={{ gap: 8, paddingVertical: 12, borderRadius: 14, backgroundColor: '#E6EAF2' }}>
                                <Icon size={18} color="#4A5470" />
                                <Text className="font-outfit-bold" style={{ ...TYPE.option, color: '#4A5470' }}>{label}</Text>
                            </TouchableOpacity>
                        ))}
                    </View>
                )}
            </View>

            <View style={{ ...CARD_STYLE, padding: 16, gap: 12 }}>
                <View className="flex-row items-center" style={{ gap: 12 }}>
                    <View className="items-center justify-center" style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: SC.blueSoft }}><FileText size={22} color={SC.blue} /></View>
                    <Text className="font-outfit-bold flex-1" style={{ ...TYPE.option, color: SC.text }}>
                        {t('locksmith.details.notesTitle')} <Text className="font-outfit-semibold" style={{ color: SC.muted }}>{t('locksmith.optional')}</Text>
                    </Text>
                </View>
                <View ref={notesField} collapsable={false}>
                    <TextField multiline value={draft.notes} onChangeText={(v) => patch({ notes: v })} onFocus={() => onFieldFocus?.(notesField.current)} placeholder={t('locksmith.details.notesPlaceholder')} maxLength={1000} style={{ borderRadius: 14 }} />
                </View>
            </View>

            <View style={{ ...CARD_STYLE, padding: 16, gap: 14 }}>
                <View className="flex-row items-center" style={{ gap: 12 }}>
                    <View className="items-center justify-center" style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: SC.blueSoft }}><Camera size={22} color={SC.blue} /></View>
                    <View className="flex-1">
                        <Text className="font-outfit-bold" style={{ ...TYPE.option, color: SC.text }}>
                            {t('locksmith.details.photosTitle')} <Text className="font-outfit-semibold" style={{ color: SC.muted }}>{t('locksmith.optional')}</Text>
                        </Text>
                        <Text className="font-outfit-regular" style={{ ...TYPE.helper, color: SC.muted, marginTop: 2 }}>{t('locksmith.details.photosSub', { count: MAX_LOCKSMITH_PHOTOS })}</Text>
                    </View>
                </View>
                {photos.length > 0 ? (
                    <View className="flex-row" style={{ gap: 10 }}>
                        {photos.map((p, i) => (
                            <View key={`${p.uri}-${i}`} style={{ width: 84, height: 84 }}>
                                <Image source={{ uri: p.uri }} style={{ width: 84, height: 84, borderRadius: 12 }} />
                                <TouchableOpacity onPress={() => onRemovePhoto(i)} accessibilityRole="button" accessibilityLabel={t('locksmith.details.removePhoto')} hitSlop={6} style={{ position: 'absolute', top: -6, right: -6, width: 24, height: 24, borderRadius: 12, backgroundColor: SC.text, alignItems: 'center', justifyContent: 'center' }}>
                                    <X size={14} color="#FFFFFF" strokeWidth={3} />
                                </TouchableOpacity>
                            </View>
                        ))}
                    </View>
                ) : null}
                {photos.length < MAX_LOCKSMITH_PHOTOS ? (
                    <View className="flex-row" style={{ gap: 10 }}>
                        {([['camera', Camera, t('locksmith.details.takePhoto')], ['library', ImageIcon, t('locksmith.details.fromLibrary')]] as const).map(([source, Icon, label]) => (
                            <TouchableOpacity key={source} onPress={() => onAddPhoto(source)} activeOpacity={0.85} accessibilityRole="button" className="flex-1 flex-row items-center justify-center" style={{ gap: 8, paddingVertical: 12, borderRadius: 14, backgroundColor: '#E6EAF2' }}>
                                <Icon size={18} color="#4A5470" />
                                <Text className="font-outfit-bold" style={{ ...TYPE.option, color: '#4A5470' }}>{label}</Text>
                            </TouchableOpacity>
                        ))}
                    </View>
                ) : null}
            </View>
        </View>
    );
}

// ───────────── Step 6 · review ─────────────

export function ReviewStep({
    draft,
    photoCount,
    hasProof,
    whenText,
    goTo,
}: {
    draft: LocksmithDraft;
    photoCount: number;
    hasProof: boolean;
    whenText: string;
    goTo: (step: number) => void;
}) {
    const { t } = useTranslation();
    return (
        <View style={{ gap: 16 }}>
            <StepHead eyebrow={locksmithEyebrow(t, 6, 'review')} title={t('locksmith.review.title')} sub={t('locksmith.review.sub')} />
            <View style={{ ...CARD_STYLE, overflow: 'hidden' }}>
                <ReviewRow icon={Car} label={t('locksmith.review.vehicle')} value={draft.vehicleName || '—'} onEdit={() => goTo(1)} />
                <ReviewRow icon={draft.modality === 'immediate' ? Zap : Clock} label={t('locksmith.review.when')} value={whenText} onEdit={() => goTo(2)} />
                <ReviewRow icon={KeyRound} label={t('locksmith.review.situation')} value={draft.situation ? t(`locksmith.situation.options.${draft.situation}.title`) : '—'} onEdit={() => goTo(3)} />
                <ReviewRow icon={MapPin} label={t('locksmith.review.place')} value={draft.pickup?.line ?? '—'} onEdit={() => goTo(4)} />
                <ReviewRow icon={IdCard} label={t('locksmith.review.proof')} value={draft.proofConfirmed ? (hasProof ? t('locksmith.review.proofWithPhoto') : t('locksmith.review.proofOnArrival')) : '—'} onEdit={() => goTo(5)} />
                <ReviewRow icon={FileText} label={t('locksmith.review.notes')} value={draft.notes.trim() || t('locksmith.review.none')} onEdit={() => goTo(5)} />
                <ReviewRow icon={Camera} label={t('locksmith.review.photos')} value={photoCount > 0 ? t('locksmith.review.photoCount', { count: photoCount }) : t('locksmith.review.none')} onEdit={() => goTo(5)} last />
            </View>
            <View className="flex-row" style={{ gap: 10, padding: 12, borderRadius: 12, backgroundColor: SC.blueSofter, borderWidth: 1, borderColor: SC.blueSoft }}>
                <ShieldCheck size={18} color={SC.blue} style={{ marginTop: 1 }} />
                <Text className="font-outfit-regular flex-1" style={{ ...TYPE.helper, color: SC.text }}>
                    <Text className="font-outfit-bold">{t('locksmith.review.noChargeTitle')} </Text>
                    {t('locksmith.review.noChargeBody')}
                </Text>
            </View>
        </View>
    );
}
