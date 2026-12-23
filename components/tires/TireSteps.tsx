import { Camera, Calendar, Car, CircleDot, FileText, MapPin, User, Wrench } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Linking, Text, TouchableOpacity, View } from 'react-native';

import { PickCard, PickChildren, PickGroup, PickItem, PickList, PickedChips } from '@/components/scheduled/picker';
import { ReviewRow } from '@/components/scheduled/Steps';
import { CARD_STYLE, Chip, FieldLabel, Note, SC, StepHead, TextField } from '@/components/scheduled/ui';
import { isShopOnly, vehicleText, windowText } from '@/lib/scheduled/draft';
import { needsSupply, needsTriage, needsWheels, TIRE_CATEGORIES, TIRE_SERVICES, WHEELS, type Wheel } from '@/lib/tires/catalog';
import { normalizeTireSize, TIRE_STEPS, type TireDraft } from '@/lib/tires/draft';
import { TYPE } from '@/lib/ui/type';

type Patch = (p: Partial<TireDraft>) => void;

export function useTireEyebrow() {
    const { t } = useTranslation();
    return (step: number) => t('tires.eyebrow', { n: step, total: TIRE_STEPS, name: t(`tires.steps.${step}`) });
}

export function TireServicesStep({ draft, patch }: { draft: TireDraft; patch: Patch }) {
    const { t } = useTranslation();
    const eyebrow = useTireEyebrow();
    const name = (code: string) => t(`tires.catalog.${code}`);
    const toggle = (code: string) =>
        patch({ services: draft.services.includes(code) ? draft.services.filter((c) => c !== code) : [...draft.services, code] });

    return (
        <View style={{ gap: 16 }}>
            <StepHead eyebrow={eyebrow(2)} title={t('tires.services.title')} sub={t('tires.services.sub')} />
            <Note>{t('tires.services.scheduledOnly')}</Note>
            <PickedChips chips={draft.services.map((code) => ({ key: code, label: name(code), onRemove: () => toggle(code) }))} />
            {/* Thirteen rows: all three groups stay open, nothing to hunt for. */}
            <PickList>
                {TIRE_CATEGORIES.map((category) => {
                    const services = TIRE_SERVICES.filter((s) => s.category === category);
                    const count = services.filter((s) => draft.services.includes(s.code)).length;
                    return (
                        <PickCard key={category} picked={count > 0} open>
                            <PickGroup icon={category === 'maintenance' ? Wrench : CircleDot} title={t(`tires.categories.${category}`)} count={count} open onPress={() => undefined} first />
                            <PickChildren>
                                {services.map((s, i) => (
                                    <PickItem
                                        key={s.code}
                                        label={name(s.code)}
                                        tag={isShopOnly(s) ? t('tires.services.inShopOnly') : undefined}
                                        on={draft.services.includes(s.code)}
                                        tone="tint"
                                        first={i === 0}
                                        onPress={() => toggle(s.code)}
                                    />
                                ))}
                            </PickChildren>
                        </PickCard>
                    );
                })}
            </PickList>
            {draft.services.includes('used_tire_sale') ? <Note tone="amber">{t('tires.services.usedNote')}</Note> : null}
        </View>
    );
}

function ChipRow<T extends string>({ options, value, onPick, label }: { options: readonly T[]; value: T | null; onPick: (v: T) => void; label: (v: T) => string }) {
    return (
        <View className="flex-row flex-wrap" style={{ gap: 8 }}>
            {options.map((o) => (
                <Chip key={o} on={value === o} onPress={() => onPick(o)}>{label(o)}</Chip>
            ))}
        </View>
    );
}

export function TireDetailsStep({ draft, patch, onTowing }: { draft: TireDraft; patch: Patch; onTowing: () => void }) {
    const { t } = useTranslation();
    const eyebrow = useTireEyebrow();
    const toggleWheel = (w: Wheel) =>
        patch({ wheelsUnknown: false, wheels: draft.wheels.includes(w) ? draft.wheels.filter((x) => x !== w) : [...draft.wheels, w] });
    const allWheels = draft.wheels.length === WHEELS.length;
    const unsafe = draft.mobility === 'immobile' || draft.safety === 'unsafe';

    const sizeField = (key: 'frontSize' | 'rearSize') => (
        <View style={{ flex: 1 }}>
            <FieldLabel>{t(`tires.details.${key}`)}</FieldLabel>
            <TextField value={draft[key]} onChangeText={(v) => patch({ [key]: v })} placeholder="225/50R17" autoCapitalize="characters" autoCorrect={false} maxLength={16} testID={`tire-${key}`} />
        </View>
    );

    return (
        <View style={{ gap: 20 }}>
            <StepHead eyebrow={eyebrow(3)} title={t('tires.details.title')} sub={t('tires.details.sub')} />

            <View style={{ gap: 10 }}>
                {draft.sizesUnknown ? null : (
                    <View className="flex-row" style={{ gap: 10 }}>
                        {sizeField('frontSize')}
                        {sizeField('rearSize')}
                    </View>
                )}
                {!draft.sizesUnknown && (normalizeTireSize(draft.frontSize) === null || normalizeTireSize(draft.rearSize) === null) ? (
                    <Text className="font-outfit-regular" style={{ ...TYPE.helper, color: SC.red }}>{t('tires.details.badSize')}</Text>
                ) : null}
                <View className="flex-row">
                    <Chip on={draft.sizesUnknown} onPress={() => patch({ sizesUnknown: !draft.sizesUnknown })}>{t('tires.details.sizesUnknown')}</Chip>
                </View>
            </View>

            {needsWheels(draft.services) ? (
                <View style={{ gap: 10 }}>
                    <FieldLabel>{t('tires.details.wheelsLabel')}</FieldLabel>
                    {/* The car seen from above: front pair, rear pair. */}
                    {[WHEELS.slice(0, 2), WHEELS.slice(2)].map((axle) => (
                        <View key={axle[0]} className="flex-row" style={{ gap: 10 }}>
                            {axle.map((w) => {
                                const on = draft.wheels.includes(w);
                                return (
                                    <TouchableOpacity
                                        key={w}
                                        onPress={() => toggleWheel(w)}
                                        activeOpacity={0.85}
                                        accessibilityRole="checkbox"
                                        accessibilityState={{ checked: on }}
                                        testID={`wheel-${w}`}
                                        style={{ ...CARD_STYLE, flex: 1, alignItems: 'center', paddingVertical: 18, gap: 6, borderWidth: on ? 1.5 : 1, borderColor: on ? SC.blue : SC.borderSoft, backgroundColor: on ? SC.blueSofter : '#FFFFFF' }}
                                    >
                                        <CircleDot size={22} color={on ? SC.blue : SC.mutedLight} />
                                        <Text className="font-outfit-semibold" style={{ ...TYPE.helper, color: SC.text }}>{t(`tires.wheels.${w}`)}</Text>
                                    </TouchableOpacity>
                                );
                            })}
                        </View>
                    ))}
                    <View className="flex-row" style={{ gap: 8 }}>
                        <Chip on={allWheels} onPress={() => patch({ wheelsUnknown: false, wheels: allWheels ? [] : [...WHEELS] })}>{t('tires.details.allWheels')}</Chip>
                        <Chip on={draft.wheelsUnknown} onPress={() => patch({ wheelsUnknown: !draft.wheelsUnknown, wheels: [] })}>{t('tires.details.notSure')}</Chip>
                    </View>
                </View>
            ) : null}

            {needsSupply(draft.services) ? (
                <View style={{ gap: 10 }}>
                    <FieldLabel>{t('tires.details.conditionLabel')}</FieldLabel>
                    <ChipRow options={['new', 'used', 'not_sure'] as const} value={draft.condition} onPick={(condition) => patch({ condition })} label={(v) => t(`tires.condition.${v}`)} />
                    <FieldLabel>{t('tires.details.brandLabel')}</FieldLabel>
                    <TextField value={draft.brand} onChangeText={(brand) => patch({ brand })} maxLength={60} />
                </View>
            ) : null}

            {needsTriage(draft.services) ? (
                <View style={{ gap: 10 }}>
                    <FieldLabel>{t('tires.details.mobilityLabel')}</FieldLabel>
                    <ChipRow options={['movable', 'immobile', 'unknown'] as const} value={draft.mobility} onPick={(mobility) => patch({ mobility })} label={(v) => t(`tires.mobility.${v}`)} />
                    <FieldLabel>{t('tires.details.safetyLabel')}</FieldLabel>
                    <ChipRow options={['safe', 'unsafe', 'unknown'] as const} value={draft.safety} onPick={(safety) => patch({ safety })} label={(v) => t(`tires.safety.${v}`)} />
                    {unsafe ? (
                        <View style={{ gap: 10 }}>
                            <Note tone="amber">{t('tires.details.unsafeNote')}</Note>
                            <View className="flex-row" style={{ gap: 8 }}>
                                <Chip on={false} onPress={() => void Linking.openURL('tel:911')}>{t('tires.details.call911')}</Chip>
                                <Chip on={false} onPress={onTowing}>{t('tires.details.towing')}</Chip>
                            </View>
                        </View>
                    ) : null}
                </View>
            ) : null}
        </View>
    );
}

export function TireReviewStep({ draft, photoCount, goTo, now }: { draft: TireDraft; photoCount: number; goTo: (step: number) => void; now: Date }) {
    const { t } = useTranslation();
    const eyebrow = useTireEyebrow();
    const shop = draft.mode === 'workshop';
    const contact = draft.contactIsOwner
        ? t('scheduled.review.me')
        : [draft.contactFirst, draft.contactLast].filter(Boolean).join(' ') + (draft.contactPhone ? ` · ${draft.contactPhone}` : '');
    const tires = [
        draft.sizesUnknown || (!draft.frontSize.trim() && !draft.rearSize.trim())
            ? t('tires.review.sizesUnknown')
            : [draft.frontSize, draft.rearSize].map((s) => normalizeTireSize(s) || '—').join(' / '),
        needsWheels(draft.services) ? (draft.wheelsUnknown ? t('tires.details.notSure') : draft.wheels.map((w) => t(`tires.wheels.${w}`)).join(', ')) : '',
        needsSupply(draft.services) ? [t('tires.review.condition', { value: t(`tires.condition.${draft.condition ?? 'not_sure'}`) }), draft.brand.trim()].filter(Boolean).join(' · ') : '',
    ].filter(Boolean).join('\n');
    const place = shop
        ? t('tires.review.centerWithin', { count: draft.radiusMiles, place: draft.location?.label || draft.location?.line || '' })
        : t('tires.review.mobileAt', { place: draft.location?.line ?? '—' });

    return (
        <View style={{ gap: 16 }}>
            <StepHead eyebrow={eyebrow(6)} title={t('scheduled.review.title')} sub={t('tires.review.sub')} />
            <View style={{ ...CARD_STYLE, overflow: 'hidden' }}>
                <ReviewRow icon={Car} label={t('scheduled.review.vehicle')} value={vehicleText(draft.vehicleName, draft.mileage)} onEdit={() => goTo(1)} />
                <ReviewRow icon={Wrench} label={t('scheduled.review.services')} value={draft.services.map((c) => t(`tires.catalog.${c}`)).join('\n')} onEdit={() => goTo(2)} />
                <ReviewRow icon={CircleDot} label={t('tires.review.tires')} value={tires} onEdit={() => goTo(3)} />
                <ReviewRow icon={MapPin} label={t('scheduled.review.location')} value={place} onEdit={() => goTo(4)} />
                {shop ? null : <ReviewRow icon={User} label={t('scheduled.review.contact')} value={contact} onEdit={() => goTo(4)} />}
                <ReviewRow icon={Calendar} label={t('scheduled.review.availability')} value={windowText(draft, now, t('scheduled.review.today'))} onEdit={() => goTo(5)} />
                <ReviewRow icon={FileText} label={t('tires.review.notes')} value={draft.symptoms.trim() || t('scheduled.review.noneProvided')} onEdit={() => goTo(5)} />
                <ReviewRow icon={Camera} label={t('scheduled.review.evidence')} value={photoCount > 0 ? t('scheduled.review.files', { count: photoCount }) : t('scheduled.review.noneAttached')} onEdit={() => goTo(5)} last />
            </View>
            {needsTriage(draft.services) ? <Note>{t('tires.review.assessment')}</Note> : null}
            <Note>{t('tires.review.noCharge')}</Note>
        </View>
    );
}
