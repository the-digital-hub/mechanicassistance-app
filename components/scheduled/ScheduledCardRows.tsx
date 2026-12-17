import { Calendar, Lock, MapPin, Store } from 'lucide-react-native';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { RequestIssueText } from '@/components/ui/RequestIssueText';
import type { AssistanceRequest } from '@/lib/dao/interfaces';
import { parseRequestNotes } from '@/lib/scheduled/provider';
import { useCityState } from '@/lib/ui/readableAddress';
import { localizedAddress } from '@/lib/ui/remoteAddress';
import { TYPE } from '@/lib/ui/type';

type WhenParts = { days: string; window: string; startTime: string } | null;

const CONDITION_TONE: Record<string, { bg: string; fg: string }> = {
    drivable: { bg: '#E7F8F1', fg: '#0E8A5F' },
    unsafe_to_drive: { bg: '#FFF4E0', fg: '#8A5200' },
    pushable_only: { bg: '#FBEDED', fg: '#B42318' },
};

/** A value as a coloured pill, with an optional icon in front. */
function Badge({ text, bg, fg, icon: Icon, testID }: { text: string; bg: string; fg: string; icon?: typeof Lock; testID?: string }) {
    return (
        <View className="flex-row items-center self-start" style={{ gap: 6, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 100, backgroundColor: bg, maxWidth: '100%' }}>
            {Icon ? <Icon size={14} color={fg} /> : null}
            <Text className="font-outfit-bold" style={{ fontSize: 14, lineHeight: 18, color: fg, flexShrink: 1 }} testID={testID}>{text}</Text>
        </View>
    );
}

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
            node: <Badge text={t(`requestAssistance.vehicleInformation.condition.${request.vehicleCondition}`, { defaultValue: request.vehicleCondition })} {...(CONDITION_TONE[request.vehicleCondition] ?? { bg: '#EAF1FF', fg: '#1E56E3' })} />,
        }] : []),
        ...(when ? [{
            key: 'when',
            label: t('appointments.list.card.rows.when'),
            node: (
                <View style={{ gap: 4 }}>
                    {when.days ? <Badge text={when.days} bg="#EAF1FF" fg="#1E56E3" icon={Calendar} /> : null}
                    {when.window ? (
                        <Text className="font-outfit-bold text-base text-gray-900">{when.window}</Text>
                    ) : when.startTime ? (
                        <Text className="font-outfit-bold text-base text-gray-900">{t('scheduledProvider.startingAt', { time: when.startTime })}</Text>
                    ) : null}
                </View>
            ),
        }] : []),
        // Where the work is done: at the customer's, or at a repair shop.
        { key: 'where', label: t('scheduledProvider.where'), node: <Badge text={t(atShop ? 'scheduledProvider.whereShop' : 'scheduledProvider.whereClient')} bg={atShop ? '#EDE9FE' : '#EAF1FF'} fg={atShop ? '#6D28D9' : '#1E56E3'} icon={atShop ? Store : MapPin} testID="scheduled-place" /> },
    ];
    return (
        <View>
            {/* What is asked is the title of the body: it is what the technician decides on. */}
            <View className="px-5 pt-5 pb-2">
                <Text className="font-outfit-bold" style={{ fontSize: 12, lineHeight: 16, letterSpacing: 1, color: '#1E56E3', marginBottom: 2 }}>{t('dashboard.mechanic.assistanceNeeded').toUpperCase()}</Text>
                <RequestIssueText requestId={request.id} fallback={request.title || request.notes} className="font-outfit-bold" style={{ ...TYPE.cardTitle, color: '#0B1530' }} />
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
                    <Text className="font-outfit-regular text-sm text-[#6B7490]">{t('scheduledProvider.addressUnlock')}</Text>
                </View>
            </View>
        </View>
    );
}
