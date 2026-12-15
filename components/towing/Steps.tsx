import { Calendar, Camera, Car, CircleHelp, Clock, FileText, Flag, ImageIcon, MapPin, Navigation, ShieldCheck, Truck, X, Zap } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Image, Text, TouchableOpacity, View } from 'react-native';

import { DateField, SelectField, type SelectOption } from '@/components/scheduled/DateTime';
import { PickReveal } from '@/components/scheduled/picker';
import { ReviewRow } from '@/components/scheduled/Steps';
import { CARD_STYLE, ChoiceCard, Chip, FieldLabel, Note, SC, StepHead, TextField } from '@/components/scheduled/ui';
import { AddressAutocomplete } from '@/components/ui/AddressAutocomplete';
import type { Address } from '@/lib/dao/interfaces';
import type { PendingAttachment } from '@/lib/media/attachments';
import type { ParsedAddress } from '@/lib/places';
import { bookableDates, dateFromKey, earliestMinutes, formatMinutes, isSameDay, timeSlots } from '@/lib/scheduled/draft';
import { MAX_TOW_PHOTOS, TRIAGE_KEYS, type TowPlace, type TowingDraft } from '@/lib/towing/draft';
import { TYPE } from '@/lib/ui/type';

type Patch = (p: Partial<TowingDraft>) => void;

/** A place from a Places suggestion. */
export function placeFromSearch(a: ParsedAddress): TowPlace | null {
    if (a.locationLat === undefined || a.locationLng === undefined) return null;
    return { source: 'search', line: a.formatted || a.street, lat: a.locationLat, lng: a.locationLng, zip: a.zip, city: a.city, state: a.state };
}

// ───────────── Step 1 · when (the vehicle is the shared VehicleStep) ─────────────

/** Now, or a day and an hour. */
export function WhenSection({ draft, patch, now }: { draft: TowingDraft; patch: Patch; now: Date }) {
    const { t, i18n } = useTranslation();
    const days = bookableDates(now);
    const earliest = draft.date ? earliestMinutes(draft.date, now) : 0;
    const timeOptions: SelectOption[] = timeSlots().map((m) => ({ value: m, label: formatMinutes(m), disabled: m < earliest }));
    const pickDay = (key: string) => {
        const min = earliestMinutes(key, now);
        patch({ date: key, ...(draft.timeMin != null && draft.timeMin < min ? { timeMin: null } : {}) });
    };
    return (
        <View style={{ gap: 12 }}>
            <FieldLabel>{t('towing.when.label')}</FieldLabel>
            <Text className="font-outfit-regular" style={{ ...TYPE.helper, color: SC.muted, marginTop: -6 }}>{t('towing.when.desc')}</Text>
            <ChoiceCard on={draft.modality === 'immediate'} onPress={() => patch({ modality: 'immediate' })} icon={Zap} title={t('towing.when.now')} sub={t('towing.when.nowSub')} />
            <ChoiceCard
                on={draft.modality === 'scheduled'}
                onPress={() => patch({ modality: 'scheduled', ...(draft.date ? {} : { date: days.find((k) => earliestMinutes(k, now) <= 20 * 60) ?? days[0] }) })}
                icon={Calendar}
                title={t('towing.when.later')}
                sub={t('towing.when.laterSub')}
            />
            {draft.modality === 'scheduled' ? (
                <PickReveal>
                    <View style={{ ...CARD_STYLE, padding: 14, gap: 12 }}>
                        <View>
                            <Text className="font-outfit-bold" style={{ ...TYPE.body, color: SC.text, marginBottom: 6 }}>{t('towing.when.day')} *</Text>
                            <DateField value={draft.date} min={dateFromKey(days[0])} max={dateFromKey(days[days.length - 1])} locale={i18n.language} onChange={pickDay} accessibilityLabel={t('towing.when.day')} />
                        </View>
                        <View>
                            <Text className="font-outfit-bold" style={{ ...TYPE.body, color: SC.text, marginBottom: 6 }}>{t('towing.when.time')} *</Text>
                            <SelectField value={draft.timeMin} options={timeOptions} placeholder={t('towing.when.selectTime')} onSelect={(m) => patch({ timeMin: m })} accessibilityLabel={t('towing.when.time')} timeGrid />
                        </View>
                        <Note tone="blue">{draft.date && isSameDay(draft.date, now) ? t('towing.when.sameDayNote') : t('towing.when.laterNote')}</Note>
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
    onPickSaved,
    onUseCurrent,
    onAddAddress,
    busy,
    error,
}: {
    draft: TowingDraft;
    patch: Patch;
    addresses: Address[];
    onPickSaved: (a: Address) => void;
    onUseCurrent: () => void;
    onAddAddress: () => void;
    busy: boolean;
    error: string | null;
}) {
    const { t } = useTranslation();
    const [pickupQuery, setPickupQuery] = useState('');
    const [destQuery, setDestQuery] = useState('');
    const pickup = draft.pickup;
    const addrLine = (a: Address) => [a.street, a.apartment, a.city, [a.state, a.zip].filter(Boolean).join(' ')].filter(Boolean).join(', ');
    return (
        <View style={{ gap: 22 }}>
            <StepHead eyebrow={t('towing.places.eyebrow')} title={t('towing.places.title')} sub={t('towing.places.sub')} />

            <View style={{ gap: 10 }}>
                <FieldLabel>{t('towing.places.pickup')}</FieldLabel>
                <ChoiceCard
                    on={pickup?.source === 'current'}
                    onPress={onUseCurrent}
                    icon={Navigation}
                    title={t('towing.places.current')}
                    sub={pickup?.source === 'current' ? pickup.line : t('towing.places.currentSub')}
                    disabled={busy}
                />
                {addresses.map((a) => {
                    const line = addrLine(a);
                    return <ChoiceCard key={a.id} on={pickup?.source === 'saved' && pickup.line === line} onPress={() => onPickSaved(a)} icon={MapPin} title={line} compact disabled={busy} />;
                })}
                {pickup?.source === 'search' ? (
                    <ChoiceCard on onPress={() => patch({ pickup: null })} icon={MapPin} title={pickup.line} compact />
                ) : (
                    <AddressAutocomplete
                        value={pickupQuery}
                        onChangeText={setPickupQuery}
                        onSelect={(a) => {
                            const place = placeFromSearch(a);
                            if (place) {
                                patch({ pickup: place });
                                setPickupQuery('');
                            }
                        }}
                        placeholder={t('towing.places.searchPickup')}
                    />
                )}
                {busy ? <ActivityIndicator color={SC.blue} /> : null}
                {error ? <Note tone="amber">{error}</Note> : null}
                {addresses.length === 0 ? (
                    <TouchableOpacity onPress={onAddAddress} accessibilityRole="button" hitSlop={8} style={{ alignSelf: 'flex-start' }}>
                        <Text className="font-outfit-bold" style={{ ...TYPE.helper, color: SC.blue }}>{t('towing.places.saveAddress')}</Text>
                    </TouchableOpacity>
                ) : null}
            </View>

            <View style={{ gap: 10 }}>
                <FieldLabel>{t('towing.places.destination')}</FieldLabel>
                <ChoiceCard on={draft.destinationTBD === false} onPress={() => patch({ destinationTBD: false })} icon={Flag} title={t('towing.places.knownDestination')} sub={t('towing.places.knownDestinationSub')} />
                <ChoiceCard on={draft.destinationTBD === true} onPress={() => patch({ destinationTBD: true, destination: null })} icon={CircleHelp} title={t('towing.places.tbd')} sub={t('towing.places.tbdSub')} />
                {draft.destinationTBD === false ? (
                    <PickReveal>
                        {draft.destination ? (
                            <ChoiceCard on onPress={() => patch({ destination: null })} icon={Flag} title={draft.destination.line} compact />
                        ) : (
                            <AddressAutocomplete
                                value={destQuery}
                                onChangeText={setDestQuery}
                                onSelect={(a) => {
                                    const place = placeFromSearch(a);
                                    if (place) {
                                        patch({ destination: place });
                                        setDestQuery('');
                                    }
                                }}
                                placeholder={t('towing.places.searchDestination')}
                            />
                        )}
                    </PickReveal>
                ) : null}
                {draft.destinationTBD === true ? <Note tone="amber">{t('towing.places.tbdNote')}</Note> : null}
            </View>
        </View>
    );
}

// ───────────── Step 3 · the seven questions, notes and photos ─────────────

export function TriageStep({
    draft,
    patch,
    photos,
    onAddPhoto,
    onRemovePhoto,
}: {
    draft: TowingDraft;
    patch: Patch;
    photos: PendingAttachment[];
    onAddPhoto: (source: 'camera' | 'library') => void;
    onRemovePhoto: (index: number) => void;
}) {
    const { t } = useTranslation();
    const answer = (key: (typeof TRIAGE_KEYS)[number], value: boolean) => patch({ triage: { ...draft.triage, [key]: value } });
    return (
        <View style={{ gap: 18 }}>
            <StepHead eyebrow={t('towing.triage.eyebrow')} title={t('towing.triage.title')} sub={t('towing.triage.sub')} />
            <View style={{ ...CARD_STYLE, overflow: 'hidden' }}>
                {TRIAGE_KEYS.map((key, i) => {
                    const value = draft.triage[key];
                    return (
                        <View key={key} style={{ padding: 14, gap: 10, borderBottomWidth: i < TRIAGE_KEYS.length - 1 ? 1 : 0, borderBottomColor: SC.borderSoft }}>
                            <View>
                                <Text className="font-outfit-bold" style={{ ...TYPE.body, color: SC.text }}>{t(`towing.triage.${key}.q`)} *</Text>
                                <Text className="font-outfit-regular" style={{ ...TYPE.helper, color: SC.muted, marginTop: 2 }}>{t(`towing.triage.${key}.hint`)}</Text>
                            </View>
                            <View className="flex-row" style={{ gap: 8 }}>
                                <Chip on={value === true} onPress={() => answer(key, true)}>{t('towing.yes')}</Chip>
                                <Chip on={value === false} onPress={() => answer(key, false)}>{t('towing.no')}</Chip>
                            </View>
                        </View>
                    );
                })}
            </View>

            <View style={{ ...CARD_STYLE, padding: 14, gap: 10 }}>
                <Text className="font-outfit-bold" style={{ ...TYPE.group, color: SC.text }}>
                    {t('towing.triage.notesTitle')} <Text className="font-outfit-semibold" style={{ color: SC.muted }}>{t('towing.optional')}</Text>
                </Text>
                <TextField multiline value={draft.notes} onChangeText={(v) => patch({ notes: v })} placeholder={t('towing.triage.notesPlaceholder')} maxLength={1000} style={{ borderRadius: 14 }} />
            </View>

            <View style={{ ...CARD_STYLE, padding: 14, gap: 12 }}>
                <View>
                    <Text className="font-outfit-bold" style={{ ...TYPE.group, color: SC.text }}>
                        {t('towing.triage.photosTitle')} <Text className="font-outfit-semibold" style={{ color: SC.muted }}>{t('towing.optional')}</Text>
                    </Text>
                    <Text className="font-outfit-regular" style={{ ...TYPE.helper, color: SC.muted, marginTop: 2 }}>{t('towing.triage.photosSub', { count: MAX_TOW_PHOTOS })}</Text>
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

export function ReviewStep({ draft, photoCount, whenText, goTo }: { draft: TowingDraft; photoCount: number; whenText: string; goTo: (step: number) => void }) {
    const { t } = useTranslation();
    const answers = TRIAGE_KEYS.map((k) => `${t(`towing.triage.${k}.short`)}: ${draft.triage[k] ? t('towing.yes') : t('towing.no')}`).join('\n');
    return (
        <View style={{ gap: 16 }}>
            <StepHead eyebrow={t('towing.review.eyebrow')} title={t('towing.review.title')} sub={t('towing.review.sub')} />
            <View style={{ ...CARD_STYLE, overflow: 'hidden' }}>
                <ReviewRow icon={Car} label={t('towing.review.vehicle')} value={draft.vehicleName || '—'} onEdit={() => goTo(1)} />
                <ReviewRow icon={draft.modality === 'immediate' ? Zap : Clock} label={t('towing.review.when')} value={whenText} onEdit={() => goTo(1)} />
                <ReviewRow icon={MapPin} label={t('towing.review.pickup')} value={draft.pickup?.line ?? '—'} onEdit={() => goTo(2)} />
                <ReviewRow icon={Flag} label={t('towing.review.destination')} value={draft.destinationTBD ? t('towing.review.destinationTbd') : draft.destination?.line ?? '—'} onEdit={() => goTo(2)} />
                <ReviewRow icon={Truck} label={t('towing.review.answers')} value={answers} onEdit={() => goTo(3)} />
                <ReviewRow icon={FileText} label={t('towing.review.notes')} value={draft.notes.trim() || t('towing.review.none')} onEdit={() => goTo(3)} />
                <ReviewRow icon={Camera} label={t('towing.review.photos')} value={photoCount > 0 ? t('towing.review.photoCount', { count: photoCount }) : t('towing.review.none')} onEdit={() => goTo(3)} last />
            </View>
            {draft.destinationTBD ? <Note tone="amber">{t('towing.places.tbdNote')}</Note> : null}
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
