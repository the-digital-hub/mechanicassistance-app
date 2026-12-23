import { useTranslation } from 'react-i18next';
import { Image, ScrollView, Text, View } from 'react-native';

import { CARD_STYLE, SC } from '@/components/scheduled/ui';
import type { MarketplaceOffer, OfferPart } from '@/lib/dao/interfaces';
import { money } from '@/lib/scheduled/offers';
import { tireLines } from '@/lib/tires/offers';

const has = (v: unknown) => v !== null && v !== undefined && v !== '';

function Fact({ label, value }: { label: string; value: unknown }) {
    if (!has(value)) return null;
    return (
        <Text className="font-outfit-regular" style={{ fontSize: 13, lineHeight: 18, color: SC.muted }}>
            {label}: <Text className="font-outfit-semibold" style={{ color: SC.text }}>{String(value)}</Text>
        </Text>
    );
}

/** One tire of an offer. A used one always shows what is known about it. */
function TireLine({ part, full }: { part: OfferPart; full: boolean }) {
    const { t } = useTranslation();
    const used = part.condition === 'used';
    const name = [part.brand, part.model].filter(has).join(' ') || part.name;
    const size = [part.size, [part.loadIndex, part.speedRating].filter(has).join('')].filter(has).join(' ');
    const where = part.wheelTarget ? t(`tires.offers.where.${part.wheelTarget}`, { defaultValue: part.wheelTarget.replace(/_/g, ' ') }) : '';
    const disclosure = used ? part.usedDisclosure : null;
    return (
        <View style={{ gap: 4 }}>
            <View className="flex-row items-center" style={{ gap: 8 }}>
                <View style={{ paddingHorizontal: 10, paddingVertical: 3, borderRadius: 100, backgroundColor: used ? SC.amberSoft : SC.greenSoft }}>
                    <Text className="font-outfit-bold" style={{ fontSize: 13, color: used ? SC.amberText : SC.greenText }}>{t(used ? 'tires.offers.used' : 'tires.offers.new')}</Text>
                </View>
                <Text className="font-outfit-semibold flex-1" style={{ fontSize: 16, lineHeight: 21, color: SC.text }}>
                    {part.quantity && part.quantity > 1 ? `${part.quantity} × ` : ''}{name}
                </Text>
            </View>
            <Text className="font-outfit-regular" style={{ fontSize: 14, lineHeight: 19, color: SC.muted }}>{[size, where].filter(has).join(' · ')}</Text>
            {full ? (
                <>
                    <Fact label={t('tires.offers.unitPrice')} value={has(part.unitPrice) ? money(part.unitPrice) : null} />
                    <Fact label={t('tires.offers.availability')} value={part.availability ? t(`tires.offers.stock.${part.availability}`, { defaultValue: part.availability.replace(/_/g, ' ') }) : null} />
                </>
            ) : null}
            {used ? (
                <View style={{ gap: 2, marginTop: 4 }}>
                    <Fact label="DOT" value={disclosure?.dotCode} />
                    <Fact label={t('tires.offers.manufactured')} value={disclosure?.manufactureDate} />
                    <Fact label={t('tires.offers.tread')} value={has(disclosure?.treadDepth32nds) ? `${disclosure?.treadDepth32nds}/32"` : null} />
                    <Fact label={t('tires.offers.condition')} value={disclosure?.observableCondition} />
                    <Fact label={t('tires.offers.repairs')} value={disclosure?.priorRepairsKnown} />
                    <Fact label={t('tires.offers.inspection')} value={disclosure?.inspectionResult} />
                    {disclosure?.realPhotoUrls?.length ? (
                        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingTop: 6 }}>
                            {disclosure.realPhotoUrls.map((uri) => <Image key={uri} source={{ uri }} style={{ width: 96, height: 96, borderRadius: 12, backgroundColor: SC.borderSoft }} />)}
                        </ScrollView>
                    ) : null}
                </View>
            ) : null}
        </View>
    );
}

/** The tires of an offer. `full` is the detail view: unit price, availability, the other charges and the warranty text. */
export function OfferTires({ offer, full = false }: { offer: MarketplaceOffer; full?: boolean }) {
    const { t } = useTranslation();
    const lines = tireLines(offer);
    const modality = offer.fulfillmentModality === 'scheduled_in_shop' ? 'inShop' : offer.fulfillmentModality === 'scheduled_mobile' ? 'mobile' : null;
    if (!lines.length && !modality) return null;
    return (
        <View style={full ? { ...CARD_STYLE, padding: 14, gap: 14 } : { gap: 14 }}>
            {modality ? <Text className="font-outfit-bold" style={{ fontSize: 14, color: SC.blue }}>{t(`tires.offers.${modality}`)}</Text> : null}
            {lines.map((part, i) => <TireLine key={i} part={part} full={full} />)}
            {full ? (
                <>
                    <Fact label={t('tires.offers.labor')} value={has(offer.laborFee) ? money(offer.laborFee) : null} />
                    <Fact label={offer.otherFeesDescription || t('tires.offers.otherFees')} value={Number(offer.otherFees) > 0 ? money(offer.otherFees) : null} />
                    <Fact label={t('tires.offers.warranty')} value={offer.warrantyNote} />
                </>
            ) : null}
        </View>
    );
}
