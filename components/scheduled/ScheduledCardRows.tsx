import { Calendar, Car, Gauge, Lock, MapPin, Store, Wrench } from 'lucide-react-native';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { RequestIssueText } from '@/components/ui/RequestIssueText';
import type { AssistanceRequest } from '@/lib/dao/interfaces';
import { parseRequestNotes } from '@/lib/scheduled/provider';
import { useCityState } from '@/lib/ui/readableAddress';
import { localizedAddress } from '@/lib/ui/remoteAddress';

type WhenParts = { days: string; window: string; startTime: string } | null;

/** One line of the card: its icon in a tile, a small label over the value. */
function Row({ icon: Icon, label, children, last }: { icon: typeof Car; label: string; children: React.ReactNode; last?: boolean }) {
    return (
        <View className={`flex-row items-center px-5 py-4 ${last ? '' : 'border-b border-gray-100'}`}>
            <View className="w-11 h-11 rounded-xl justify-center items-center mr-4" style={{ backgroundColor: '#E9F1FF' }}>
                <Icon size={20} color="#0047AB" />
            </View>
            <View className="flex-1">
                <Text className="font-outfit-semibold text-xs tracking-widest text-gray-400 mb-0.5">{label}</Text>
                {children}
            </View>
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
    return (
        <View>
            <Row icon={Wrench} label={t('dashboard.mechanic.assistanceNeeded')}>
                <RequestIssueText requestId={request.id} fallback={request.title || request.notes} className="font-outfit-bold text-base text-gray-900" />
            </Row>
            <Row icon={Car} label={t('dashboard.mechanic.vehicle')}>
                <Text className="font-outfit-bold text-base text-gray-900">{request.car}</Text>
            </Row>
            {request.vehicleCondition ? (
                <Row icon={Gauge} label={t('appointments.list.card.rows.condition').toUpperCase()}>
                    <Text className="font-outfit-bold text-base text-gray-900">{t(`requestAssistance.vehicleInformation.condition.${request.vehicleCondition}`, { defaultValue: request.vehicleCondition })}</Text>
                </Row>
            ) : null}
            {when ? (
                <Row icon={Calendar} label={t('appointments.list.card.rows.when')}>
                    {when.days ? <Text className="font-outfit-bold text-base text-gray-900">{when.days}</Text> : null}
                    {when.window ? (
                        <Text className="font-outfit-bold text-base text-gray-900">{when.window}</Text>
                    ) : when.startTime ? (
                        <Text className="font-outfit-bold text-base text-gray-900">{t('scheduledProvider.startingAt', { time: when.startTime })}</Text>
                    ) : null}
                </Row>
            ) : null}
            {/* Where the work is done: at the customer's, or at a repair shop, as a row like the others. */}
            <Row icon={atShop ? Store : MapPin} label={t('scheduledProvider.where')}>
                <Text className="font-outfit-bold text-base text-gray-900" testID="scheduled-place">{t(atShop ? 'scheduledProvider.whereShop' : 'scheduledProvider.whereClient')}</Text>
            </Row>
            {/* The address, as on the immediate card: a bar where the street would be, the city and zip, and when the exact one opens. */}
            <View className="flex-row px-5 py-4" testID="scheduled-address">
                <View className="w-11 h-11 rounded-xl justify-center items-center mr-4" style={{ backgroundColor: '#E9F1FF' }}>
                    <Lock size={20} color="#0047AB" />
                </View>
                <View className="flex-1">
                    <Text className="font-outfit-semibold text-xs tracking-widest text-gray-400 mb-1.5">{t('dashboard.mechanic.address')}</Text>
                    <View className="h-4 rounded-md mb-1.5" style={{ backgroundColor: '#E5E7EB', width: '75%' }} />
                    {cityLine ? <Text className="font-outfit-bold text-base text-gray-900">{cityLine}</Text> : null}
                    <Text className="font-outfit-regular text-sm text-gray-400 mt-0.5">{t('scheduledProvider.addressUnlock')}</Text>
                </View>
            </View>
        </View>
    );
}
