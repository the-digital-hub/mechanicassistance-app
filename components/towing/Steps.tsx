import { Briefcase, Calendar, Camera, Car, Check, Clock, Cog, FileText, Flag, Home, ImageIcon, KeyRound, Lock, MapPin, Mountain, RefreshCcw, RotateCw, ShieldCheck, Truck, Warehouse, X, Zap } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Image, Platform, Text, TouchableOpacity, View } from 'react-native';

import { DateField, SelectField, type SelectOption } from '@/components/scheduled/DateTime';
import { PickReveal } from '@/components/scheduled/picker';
import { ReviewRow } from '@/components/scheduled/Steps';
import { CARD_STYLE, ChoiceCard, Chip, FieldLabel, Note, SC, StepHead, TextField } from '@/components/scheduled/ui';
import { AddressAutocomplete } from '@/components/ui/AddressAutocomplete';
import { LocationMapPicker } from '@/components/location/LocationMapPicker';
import { ChangeBadge } from '@/components/ui/ChangeBadge';
import { addressDisplayName } from '@/lib/address';
import type { Address } from '@/lib/dao/interfaces';
import type { PendingAttachment } from '@/lib/media/attachments';
import type { ParsedAddress } from '@/lib/places';
import { bookableDates, dateFromKey, earliestMinutes, formatMinutes, isSameDay, timeSlots } from '@/lib/scheduled/draft';
import { MAX_TOW_PHOTOS, TOWING_STEPS, TRIAGE_KEYS, type TowPlace, type TowingDraft } from '@/lib/towing/draft';
import { TYPE } from '@/lib/ui/type';

type Patch = (p: Partial<TowingDraft>) => void;

/** "STEP 3 · PLACES", like the badges of the immediate request. */
export function towEyebrow(t: (key: string, options?: Record<string, unknown>) => string, n: number, key: 'vehicle' | 'when' | 'places' | 'triage' | 'review'): string {
    return t('requestSteps.eyebrow', { n, total: TOWING_STEPS, name: t(`towing.${key}.eyebrow`) }).toUpperCase();
}

/** A place from one of the owner's saved addresses: only when it has coordinates (a tow is quoted by the miles). */
export function placeFromSaved(a: Address): TowPlace | null {
    if (typeof a.locationLat !== 'number' || typeof a.locationLng !== 'number') return null;
    const line = [a.street, a.city].filter(Boolean).join(', ');
    if (!line) return null;
    return { source: 'saved', line, lat: a.locationLat, lng: a.locationLng, zip: a.zip ?? '', city: a.city ?? '', state: a.state ?? '' };
}

/** A place from a Places suggestion. */
export function placeFromSearch(a: ParsedAddress): TowPlace | null {
    if (a.locationLat === undefined || a.locationLng === undefined) return null;
    return { source: 'search', line: a.formatted || a.street, lat: a.locationLat, lng: a.locationLng, zip: a.zip, city: a.city, state: a.state };
}

// ───────────── Step 1 · when (the vehicle is the shared VehicleStep) ─────────────

type WhenDraft = Pick<TowingDraft, 'modality' | 'date' | 'timeMin'>;

/** Now, or a day and an hour. `ns` is the translation namespace of its texts: the locksmith request uses the same section with its own words. */
export function WhenSection({ draft, patch, now, ns = 'towing.when' }: { draft: WhenDraft; patch: (p: Partial<WhenDraft>) => void; now: Date; ns?: string }) {
    const { t, i18n } = useTranslation();
    const tw = (key: string) => t(`${ns}.${key}`);
    const days = bookableDates(now);
    const earliest = draft.date ? earliestMinutes(draft.date, now) : 0;
    const timeOptions: SelectOption[] = timeSlots().map((m) => ({ value: m, label: formatMinutes(m), disabled: m < earliest }));
    const pickDay = (key: string) => {
        const min = earliestMinutes(key, now);
        patch({ date: key, ...(draft.timeMin != null && draft.timeMin < min ? { timeMin: null } : {}) });
    };
    return (
        <View style={{ gap: 12 }}>
            <FieldLabel>{tw('label')}</FieldLabel>
            <Text className="font-outfit-regular" style={{ ...TYPE.helper, color: SC.muted, marginTop: -6 }}>{tw('desc')}</Text>
            <ChoiceCard on={draft.modality === 'immediate'} onPress={() => patch({ modality: 'immediate' })} icon={Zap} title={tw('now')} sub={tw('nowSub')} />
            <ChoiceCard
                on={draft.modality === 'scheduled'}
                onPress={() => patch({ modality: 'scheduled', ...(draft.date ? {} : { date: days.find((k) => earliestMinutes(k, now) <= 20 * 60) ?? days[0] }) })}
                icon={Calendar}
                title={tw('later')}
                sub={tw('laterSub')}
            />
            {draft.modality === 'scheduled' ? (
                <PickReveal>
                    <View style={{ ...CARD_STYLE, padding: 14, gap: 12 }}>
                        <View>
                            <Text className="font-outfit-bold" style={{ ...TYPE.body, color: SC.text, marginBottom: 6 }}>{tw('day')} *</Text>
                            <DateField value={draft.date} min={dateFromKey(days[0])} max={dateFromKey(days[days.length - 1])} locale={i18n.language} onChange={pickDay} accessibilityLabel={tw('day')} />
                        </View>
                        <View>
                            <Text className="font-outfit-bold" style={{ ...TYPE.body, color: SC.text, marginBottom: 6 }}>{tw('time')} *</Text>
                            <SelectField value={draft.timeMin} options={timeOptions} placeholder={tw('selectTime')} onSelect={(m) => patch({ timeMin: m })} accessibilityLabel={tw('time')} timeGrid />
                        </View>
                        <Note tone="blue">{draft.date && isSameDay(draft.date, now) ? tw('sameDayNote') : tw('laterNote')}</Note>
                    </View>
                </PickReveal>
            ) : null}
        </View>
    );
}

// ───────────── Step 2 · pickup and destination ─────────────

export function PlacesStep({
    draft,
    patch,
    addresses,
    onFieldFocus,
    jumpToDestination,
    onJump,
}: {
    draft: TowingDraft;
    patch: Patch;
    addresses: Address[];
    /** Opened from "Edit" on the destination: the screen brings the destination block to the top instead of showing the pickup. */
    jumpToDestination?: boolean;
    onJump?: (section: View | null) => void;
    /** An address field was focused: the screen brings it to just above the keyboard (its suggestions open upward). */
    onFieldFocus?: (field: View | null) => void;
}) {
    const { t } = useTranslation();
    const destField = useRef<View>(null);
    const destSection = useRef<View>(null);
    useEffect(() => {
        if (!jumpToDestination) return;
        const id = setTimeout(() => onJump?.(destSection.current), 80);
        return () => clearTimeout(id);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [jumpToDestination]);
    const [destQuery, setDestQuery] = useState('');
    // The saved addresses that can be the destination: with coordinates, and not the place the vehicle is picked up from.
    const savedDestinations = addresses
        .map((address) => ({ address, place: placeFromSaved(address) }))
        .filter((x): x is { address: Address; place: TowPlace } => x.place !== null && !(draft.pickup && Math.abs(x.place.lat - draft.pickup.lat) < 0.0005 && Math.abs(x.place.lng - draft.pickup.lng) < 0.0005))
        .slice(0, 4);
    return (
        <View style={{ gap: 22 }}>
            <StepHead eyebrow={towEyebrow(t, 3, 'places')} title={t('towing.places.title')} sub={t('towing.places.sub')} />

            <View style={{ gap: 10 }}>
                <Text className="font-outfit-bold" style={{ ...TYPE.group, color: SC.text }} accessibilityRole="header">{t('towing.places.pickup')}</Text>
                {/* The same picker as the immediate request: search, map with a pin, and the saved addresses behind "Change". */}
                <LocationMapPicker value={draft.pickup} onChange={(pickup) => patch({ pickup })} addresses={addresses} onSearchFocus={onFieldFocus} />
            </View>

            <View ref={destSection} collapsable={false} style={{ gap: 10 }}>
                <Text className="font-outfit-bold" style={{ ...TYPE.group, color: SC.text }} accessibilityRole="header">{t('towing.places.destination')}</Text>
                {draft.destination ? (
                    <ChoiceCard on onPress={() => patch({ destinationTBD: null, destination: null })} icon={Flag} title={draft.destination.line} compact action={<ChangeBadge label={t('towing.places.change')} />} />
                ) : (
                    // The destination is required: type it right here, or take one of the owner's saved addresses with one tap (so an address is not typed twice).
                    <>
                        <View ref={destField} collapsable={false}>
                            <AddressAutocomplete
                                dropUp={Platform.OS === 'ios'}
                                onFocus={() => onFieldFocus?.(destField.current)}
                                value={destQuery}
                                onChangeText={setDestQuery}
                                onSelect={(a) => {
                                    const place = placeFromSearch(a);
                                    if (place) {
                                        patch({ destination: place, destinationTBD: false });
                                        setDestQuery('');
                                    }
                                }}
                                placeholder={t('towing.places.searchDestination')}
                            />
                        </View>
                        {savedDestinations.length > 0 ? (
                            <View style={{ gap: 8 }} testID="tow-destination-saved">
                                <FieldLabel>{t('towing.places.savedDestinations')}</FieldLabel>
                                {savedDestinations.map(({ address, place }) => {
                                    const name = addressDisplayName(address, t) ?? t('towing.places.savedOther');
                                    const Icon = address.type === 'work' ? Briefcase : address.type === 'home' ? Home : MapPin;
                                    return (
                                        <ChoiceCard
                                            key={address.id ?? place.line}
                                            on={false}
                                            compact
                                            icon={Icon}
                                            title={name}
                                            sub={place.line}
                                            onPress={() => patch({ destination: place, destinationTBD: false })}
                                        />
                                    );
                                })}
                            </View>
                        ) : null}
                    </>
                )}
            </View>
        </View>
    );
}

// ───────────── Step 3 · the seven questions, notes and photos ─────────────

/** One icon per question, so the list reads at a glance. */
const TRIAGE_ICONS = { canMove: RotateCw, canShiftToNeutral: Cog, wheelsLocked: Lock, hasHeightRestriction: Warehouse, needsWinch: Mountain, isRolledOver: RefreshCcw, keysAvailable: KeyRound } as const;

/** How far along the seven questions are: one segment per question, filled as each is answered. */
export function TriageProgress({ triage }: { triage: TowingDraft['triage'] }) {
    const { t } = useTranslation();
    const done = TRIAGE_KEYS.filter((k) => triage[k] !== null).length;
    return (
        <View style={{ ...CARD_STYLE, padding: 14, gap: 10 }}>
            <View className="flex-row items-center justify-between">
                <Text className="font-outfit-bold" style={{ ...TYPE.option, color: SC.text }}>{t('towing.triage.progress', { done, total: TRIAGE_KEYS.length })}</Text>
                {done === TRIAGE_KEYS.length ? <ShieldCheck size={20} color={SC.greenText} /> : null}
            </View>
            <View className="flex-row" style={{ gap: 5 }}>
                {TRIAGE_KEYS.map((key) => (
                    <View key={key} style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: triage[key] !== null ? SC.blue : SC.blueSoft }} />
                ))}
            </View>
        </View>
    );
}

export function TriageStep({
    draft,
    patch,
    photos,
    onAddPhoto,
    onRemovePhoto,
    onProgressLayout,
    onFieldFocus,
}: {
    draft: TowingDraft;
    patch: Patch;
    photos: PendingAttachment[];
    onAddPhoto: (source: 'camera' | 'library') => void;
    onRemovePhoto: (index: number) => void;
    /** Where the progress card ends inside this step (so the screen knows when it scrolled out of view). */
    onProgressLayout?: (bottom: number) => void;
    /** The notes field asks the screen to scroll it above the keyboard (the screen does not scroll to focused fields by itself). */
    onFieldFocus?: (field: View | null) => void;
}) {
    const { t } = useTranslation();
    const notesField = useRef<View>(null);
    const answer = (key: (typeof TRIAGE_KEYS)[number], value: boolean) => patch({ triage: { ...draft.triage, [key]: value } });
    return (
        <View style={{ gap: 18 }}>
            <StepHead eyebrow={towEyebrow(t, 4, 'triage')} title={t('towing.triage.title')} sub={t('towing.triage.sub')} />

            {/* How far along. The screen repeats it pinned to the top once this one is scrolled out of view. */}
            <View onLayout={(e) => onProgressLayout?.(e.nativeEvent.layout.y + e.nativeEvent.layout.height)}>
                <TriageProgress triage={draft.triage} />
            </View>

            {TRIAGE_KEYS.map((key) => {
                const value = draft.triage[key];
                const Icon = TRIAGE_ICONS[key];
                const answered = value !== null;
                return (
                    <View key={key} style={{ ...CARD_STYLE, padding: 16, gap: 14, borderWidth: 1.5, borderColor: answered ? '#BFD2FF' : SC.borderSoft }}>
                        <View className="flex-row items-center" style={{ gap: 12 }}>
                            <View className="items-center justify-center" style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: SC.blueSoft }}>
                                <Icon size={22} color={SC.blue} />
                            </View>
                            <View className="flex-1">
                                <Text className="font-outfit-bold" style={{ ...TYPE.option, color: SC.text }}>{t(`towing.triage.${key}.q`)}</Text>
                                <Text className="font-outfit-regular" style={{ ...TYPE.helper, color: SC.muted, marginTop: 2 }}>{t(`towing.triage.${key}.hint`)}</Text>
                            </View>
                            {answered ? (
                                <View className="items-center justify-center" style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: SC.greenSoft }}>
                                    <Check size={15} color={SC.greenText} strokeWidth={3} />
                                </View>
                            ) : null}
                        </View>
                        <View className="flex-row" style={{ gap: 10 }}>
                            {([[true, t('towing.yes')], [false, t('towing.no')]] as const).map(([option, label]) => {
                                const on = value === option;
                                return (
                                    <TouchableOpacity
                                        key={String(option)}
                                        onPress={() => answer(key, option)}
                                        activeOpacity={0.85}
                                        accessibilityRole="button"
                                        accessibilityState={{ selected: on }}
                                        className="flex-1 items-center justify-center"
                                        style={{ minHeight: 48, borderRadius: 14, backgroundColor: on ? SC.blue : '#E6EAF2' }}
                                    >
                                        <Text className="font-outfit-bold" style={{ ...TYPE.option, color: on ? '#FFFFFF' : '#4A5470' }}>{label}</Text>
                                    </TouchableOpacity>
                                );
                            })}
                        </View>
                    </View>
                );
            })}

            <View style={{ ...CARD_STYLE, padding: 16, gap: 12 }}>
                <View className="flex-row items-center" style={{ gap: 12 }}>
                    <View className="items-center justify-center" style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: SC.blueSoft }}><FileText size={22} color={SC.blue} /></View>
                    <Text className="font-outfit-bold flex-1" style={{ ...TYPE.option, color: SC.text }}>
                        {t('towing.triage.notesTitle')} <Text className="font-outfit-semibold" style={{ color: SC.muted }}>{t('towing.optional')}</Text>
                    </Text>
                </View>
                <View ref={notesField} collapsable={false}>
                    <TextField multiline value={draft.notes} onChangeText={(v) => patch({ notes: v })} onFocus={() => onFieldFocus?.(notesField.current)} placeholder={t('towing.triage.notesPlaceholder')} maxLength={1000} style={{ borderRadius: 14 }} />
                </View>
            </View>

            <View style={{ ...CARD_STYLE, padding: 16, gap: 14 }}>
                <View className="flex-row items-center" style={{ gap: 12 }}>
                    <View className="items-center justify-center" style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: SC.blueSoft }}><Camera size={22} color={SC.blue} /></View>
                    <View className="flex-1">
                        <Text className="font-outfit-bold" style={{ ...TYPE.option, color: SC.text }}>
                            {t('towing.triage.photosTitle')} <Text className="font-outfit-semibold" style={{ color: SC.muted }}>{t('towing.optional')}</Text>
                        </Text>
                        <Text className="font-outfit-regular" style={{ ...TYPE.helper, color: SC.muted, marginTop: 2 }}>{t('towing.triage.photosSub', { count: MAX_TOW_PHOTOS })}</Text>
                    </View>
                </View>
                {photos.length > 0 ? (
                    <View className="flex-row" style={{ gap: 10 }}>
                        {photos.map((p, i) => (
                            <View key={`${p.uri}-${i}`} style={{ width: 84, height: 84 }}>
                                <Image source={{ uri: p.uri }} style={{ width: 84, height: 84, borderRadius: 12 }} />
                                <TouchableOpacity onPress={() => onRemovePhoto(i)} accessibilityRole="button" accessibilityLabel={t('towing.triage.removePhoto')} hitSlop={6} style={{ position: 'absolute', top: -6, right: -6, width: 24, height: 24, borderRadius: 12, backgroundColor: SC.text, alignItems: 'center', justifyContent: 'center' }}>
                                    <X size={14} color="#FFFFFF" strokeWidth={3} />
                                </TouchableOpacity>
                            </View>
                        ))}
                    </View>
                ) : null}
                {photos.length < MAX_TOW_PHOTOS ? (
                    <View className="flex-row" style={{ gap: 10 }}>
                        {([['camera', Camera, t('towing.triage.takePhoto')], ['library', ImageIcon, t('towing.triage.fromLibrary')]] as const).map(([source, Icon, label]) => (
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

// ───────────── Step 4 · review ─────────────

export function ReviewStep({ draft, photoCount, whenText, goTo }: { draft: TowingDraft; photoCount: number; whenText: string; goTo: (step: number, section?: 'destination') => void }) {
    const { t } = useTranslation();
    const answers = TRIAGE_KEYS.map((k) => `${t(`towing.triage.${k}.short`)}: ${draft.triage[k] ? t('towing.yes') : t('towing.no')}`).join('\n');
    return (
        <View style={{ gap: 16 }}>
            <StepHead eyebrow={towEyebrow(t, 5, 'review')} title={t('towing.review.title')} sub={t('towing.review.sub')} />
            <View style={{ ...CARD_STYLE, overflow: 'hidden' }}>
                <ReviewRow icon={Car} label={t('towing.review.vehicle')} value={draft.vehicleName || '—'} onEdit={() => goTo(1)} />
                <ReviewRow icon={draft.modality === 'immediate' ? Zap : Clock} label={t('towing.review.when')} value={whenText} onEdit={() => goTo(2)} />
                <ReviewRow icon={MapPin} label={t('towing.review.pickup')} value={draft.pickup?.line ?? '—'} onEdit={() => goTo(3)} />
                <ReviewRow icon={Flag} label={t('towing.review.destination')} value={draft.destination?.line ?? '—'} onEdit={() => goTo(3, 'destination')} />
                <ReviewRow icon={Truck} label={t('towing.review.answers')} value={answers} onEdit={() => goTo(4)} />
                <ReviewRow icon={FileText} label={t('towing.review.notes')} value={draft.notes.trim() || t('towing.review.none')} onEdit={() => goTo(4)} />
                <ReviewRow icon={Camera} label={t('towing.review.photos')} value={photoCount > 0 ? t('towing.review.photoCount', { count: photoCount }) : t('towing.review.none')} onEdit={() => goTo(4)} last />
            </View>
            <View className="flex-row" style={{ gap: 10, padding: 12, borderRadius: 12, backgroundColor: SC.blueSofter, borderWidth: 1, borderColor: SC.blueSoft }}>
                <ShieldCheck size={18} color={SC.blue} style={{ marginTop: 1 }} />
                <Text className="font-outfit-regular flex-1" style={{ ...TYPE.helper, color: SC.text }}>
                    <Text className="font-outfit-bold">{t('towing.review.noChargeTitle')} </Text>
                    {t('towing.review.noChargeBody')}
                </Text>
            </View>
        </View>
    );
}
