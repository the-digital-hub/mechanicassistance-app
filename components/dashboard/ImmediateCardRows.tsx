import { Car, DollarSign, Gauge, Wrench } from 'lucide-react-native';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { CardRow } from '@/components/dashboard/CardRow';
import { RequestIssueText } from '@/components/ui/RequestIssueText';
import type { AssistanceRequest } from '@/lib/dao/interfaces';
import { vehicleName } from '@/lib/vehicle';

/**
 * The rows of an immediate request's card, in the order a technician decides by: what is needed, the vehicle and how drivable it is,
 * and what it pays. The address (hidden until accepted) and the map follow, outside of these rows.
 */
export function ImmediateCardRows({ request }: { request: AssistanceRequest }) {
    const { t } = useTranslation();
    return (
        <View>
            <CardRow icon={Wrench} label={t('dashboard.mechanic.assistanceNeeded')}>
                <RequestIssueText requestId={request.id} fallback={request.notes || request.title} className="font-outfit-bold text-base text-gray-900" />
            </CardRow>
            <CardRow icon={Car} label={t('dashboard.mechanic.vehicle')}>
                <Text className="font-outfit-bold text-base text-gray-900">{vehicleName(request.car)}</Text>
            </CardRow>
            {request.vehicleCondition ? (
                <CardRow icon={Gauge} label={t('appointments.list.card.rows.condition').toUpperCase()}>
                    <Text className="font-outfit-bold text-base text-gray-900">{t(`requestAssistance.vehicleInformation.condition.${request.vehicleCondition}`, { defaultValue: request.vehicleCondition })}</Text>
                </CardRow>
            ) : null}
            <CardRow icon={DollarSign} label={t('dashboard.mechanic.budget')}>
                <Text className="font-outfit-bold text-base text-gray-900">{request.price ? `$${request.price}` : request.budget || t('dashboard.mechanic.priceCalculating')}</Text>
            </CardRow>
        </View>
    );
}
