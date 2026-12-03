import { Calendar, Car, Clock, Gauge, Wrench } from 'lucide-react-native';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { RequestIssueText } from '@/components/ui/RequestIssueText';
import type { AssistanceRequest } from '@/lib/dao/interfaces';
import { parseRequestNotes } from '@/lib/scheduled/provider';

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
 * The rows of a scheduled request's card, in the order a technician decides by: when it is wanted (the whole range and the hours),
 * what is needed and the vehicle.
 */
export function ScheduledCardRows({ request, when }: { request: AssistanceRequest; when: WhenParts }) {
    const { t } = useTranslation();
    const atShop = parseRequestNotes(request.notes, request.date).mode === 'workshop';
    // How long the request still takes quotes: until its offers window closes.
    const closes = request.offersCloseAt ? new Date(request.offersCloseAt) : null;
    const hoursLeft = closes && !isNaN(closes.getTime()) ? Math.max(0, Math.round((closes.getTime() - Date.now()) / 3600000)) : null;
    return (
        <View>
            {/* Where the work is done: at the customer's, or at a repair shop (the same pill as in the request's detail). */}
            <View className="flex-row px-5 pt-3 pb-1">
                <View style={{ paddingHorizontal: 10, paddingVertical: 5, borderRadius: 100, backgroundColor: '#EAF1FF' }} testID="scheduled-place">
                    <Text className="font-outfit-bold" style={{ fontSize: 12, letterSpacing: 0.6, color: '#1E56E3' }}>{t(atShop ? 'scheduledProvider.atShop' : 'scheduledProvider.atClient')}</Text>
                </View>
            </View>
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
            {hoursLeft !== null ? (
                <Row icon={Clock} label={t('scheduledProvider.quoteCard.decidesLabel')}>
                    <Text className="font-outfit-bold text-base text-gray-900" testID="offers-left">{t('scheduledProvider.hoursLeft', { count: hoursLeft })}</Text>
                </Row>
            ) : null}
            <Row icon={Wrench} label={t('dashboard.mechanic.assistanceNeeded')}>
                <RequestIssueText requestId={request.id} fallback={request.title || request.notes} className="font-outfit-bold text-base text-gray-900" />
            </Row>
            <Row icon={Car} label={t('dashboard.mechanic.vehicle')} last={!request.vehicleCondition}>
                <Text className="font-outfit-bold text-base text-gray-900">{request.car}</Text>
            </Row>
            {request.vehicleCondition ? (
                <Row icon={Gauge} label={t('appointments.list.card.rows.condition').toUpperCase()} last>
                    <Text className="font-outfit-bold text-base text-gray-900">{t(`requestAssistance.vehicleInformation.condition.${request.vehicleCondition}`, { defaultValue: request.vehicleCondition })}</Text>
                </Row>
            ) : null}
        </View>
    );
}
