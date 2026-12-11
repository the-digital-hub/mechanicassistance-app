import { Car, DollarSign, Timer, Wrench } from 'lucide-react-native';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { CardRow } from '@/components/dashboard/CardRow';
import { RequestIssueText } from '@/components/ui/RequestIssueText';
import type { AssistanceRequest } from '@/lib/dao/interfaces';
import { DEFAULT_CALL_MINUTES } from '@/lib/video/callLength';
import { vehicleName } from '@/lib/vehicle';

/**
 * The rows of a video call request's card, in the order a technician decides by: what is needed, the vehicle, how long the call lasts
 * and what it pays. A call is remote, so there is no address, map or distance.
 */
export function VideoCallCardRows({ request }: { request: AssistanceRequest }) {
    const { t } = useTranslation();
    return (
        <View>
            <CardRow icon={Wrench} label={t('dashboard.mechanic.assistanceNeeded')}>
                <RequestIssueText requestId={request.id} fallback={request.notes || request.title} className="font-outfit-bold text-base text-gray-900" />
            </CardRow>
            <CardRow icon={Car} label={t('dashboard.mechanic.vehicle')}>
                <Text className="font-outfit-bold text-base text-gray-900">{vehicleName(request.car)}</Text>
            </CardRow>
            <CardRow icon={Timer} label={t('requestDetail.videoDuration')} testID="request-duration">
                <Text className="font-outfit-bold text-base text-gray-900">{t('requestDetail.videoDurationValue', { count: request.durationMinutes || DEFAULT_CALL_MINUTES })}</Text>
            </CardRow>
            <CardRow icon={DollarSign} label={t('dashboard.mechanic.budget')} last>
                <Text className="font-outfit-bold text-base text-gray-900">{request.price ? `$${request.price}` : request.budget || t('dashboard.mechanic.priceCalculating')}</Text>
            </CardRow>
        </View>
    );
}
