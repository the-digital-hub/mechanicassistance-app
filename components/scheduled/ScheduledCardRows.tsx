import { Lock } from 'lucide-react-native';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { RequestIssueText } from '@/components/ui/RequestIssueText';
import type { AssistanceRequest } from '@/lib/dao/interfaces';
import { parseRequestNotes } from '@/lib/scheduled/provider';
import { useCityState } from '@/lib/ui/readableAddress';
import { localizedAddress } from '@/lib/ui/remoteAddress';

type WhenParts = { days: string; window: string; startTime: string } | null;

/** One fact of the card: a small label over its value, two to a line (no icon, no row of its own). */
function Cell({ label, children, full }: { label: string; children: React.ReactNode; full?: boolean }) {
    return (
        <View style={{ width: full ? '100%' : '50%', paddingRight: full ? 0 : 12, paddingVertical: 8 }}>
            <Text className="font-outfit-semibold text-xs tracking-widest" style={{ color: '#6B7490', marginBottom: 2 }}>{label.toUpperCase()}</Text>
            {children}
        </View>
    );
}

/**
 * The rows of a scheduled request's card, in the order a technician decides by: what is needed, the vehicle, when it is wanted (the whole
 * range and the hours) and where. The map, the distance, the budget and the time left come after, in the offer panel.
 */
export function ScheduledCardRows({ request, when }: { request: AssistanceRequest; when: WhenParts }) {
    const { t } = useTranslation();
    const atShop = parseRequestNotes(request.notes, request.date).mode === 'workshop';
    // The street stays hidden: only the city and state (and the zip) show, like on the immediate card.
    const addressParts = String(localizedAddress(request.address, t) || '').split(',').map((p) => p.trim()).filter(Boolean);
    // A scheduled request often comes with only its zip: then the city and state are looked up from its coordinates.
    const namedCity = addressParts.length > 1;
    const lookedUp = useCityState(request.locationLat, request.locationLng, !namedCity);
    const cityLine = namedCity
        ? `${addressParts.slice(1).join(', ')}${request.zip ? ` · ${request.zip}` : ''}`
        : lookedUp
            ? `${lookedUp}${request.zip ? ` · ${request.zip}` : ''}`
            : String(localizedAddress(request.address, t) || request.zip || '');
    const cells: { key: string; label: string; node: React.ReactNode }[] = [
        { key: 'vehicle', label: t('dashboard.mechanic.vehicle'), node: <Text className="font-outfit-bold text-base text-gray-900">{request.car}</Text> },
        ...(request.vehicleCondition ? [{
            key: 'condition',
            label: t('appointments.list.card.rows.condition'),
            node: <Text className="font-outfit-bold text-base text-gray-900">{t(`requestAssistance.vehicleInformation.condition.${request.vehicleCondition}`, { defaultValue: request.vehicleCondition })}</Text>,
        }] : []),
        ...(when ? [{
            key: 'when',
            label: t('appointments.list.card.rows.when'),
            node: (
                <>
                    {when.days ? <Text className="font-outfit-bold text-base text-gray-900">{when.days}</Text> : null}
                    {when.window ? (
                        <Text className="font-outfit-bold text-base text-gray-900">{when.window}</Text>
                    ) : when.startTime ? (
                        <Text className="font-outfit-bold text-base text-gray-900">{t('scheduledProvider.startingAt', { time: when.startTime })}</Text>
                    ) : null}
                </>
            ),
        }] : []),
        // Where the work is done: at the customer's, or at a repair shop.
        { key: 'where', label: t('scheduledProvider.where'), node: <Text className="font-outfit-bold text-base text-gray-900" testID="scheduled-place">{t(atShop ? 'scheduledProvider.whereShop' : 'scheduledProvider.whereClient')}</Text> },
    ];
    return (
        <View>
            {/* What is asked is the title of the body: it is what the technician decides on. */}
            <View className="px-5 pt-4 pb-1">
                <RequestIssueText requestId={request.id} fallback={request.title || request.notes} className="font-outfit-bold text-lg text-gray-900" />
            </View>
            {/* The facts, two to a line. */}
            <View className="flex-row flex-wrap px-5 pb-2">
                {cells.map((c, i) => (
                    <Cell key={c.key} label={c.label} full={i === cells.length - 1 && cells.length % 2 === 1}>{c.node}</Cell>
                ))}
            </View>
            {/* The address on one line: the city and zip, and when the exact one opens. */}
            <View className="flex-row items-center px-5 py-3 border-t border-gray-100" style={{ gap: 12 }} testID="scheduled-address">
                <Lock size={18} color="#0047AB" />
                <View className="flex-1">
                    {cityLine ? <Text className="font-outfit-bold text-base text-gray-900">{cityLine}</Text> : null}
                    <Text className="font-outfit-regular text-sm text-gray-400">{t('scheduledProvider.addressUnlock')}</Text>
                </View>
            </View>
        </View>
    );
}
