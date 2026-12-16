import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { canQuote, setupTips, type SetupTip } from '@/lib/towing/setupTips';
import { useTowingOnboarding } from '@/lib/towing/useTowingOnboarding';
import type { AssistanceRequest } from '@/lib/dao/interfaces';
import { appAlert } from '@/lib/ui/appAlert';

/**
 * What stands between the tow provider and answering a request: the setup tips (the same state as the setup centre), and what happens when
 * a request is tapped. The provider can always look at the requests; the impediment shows only when they try to answer one, and only when
 * something is still theirs to do. An account that only waits for the platform's review (insurance in review) is not stopped: the request opens.
 */
export function useQuoteGate() {
    const router = useRouter();
    const { t } = useTranslation();
    const { snapshot, summary } = useTowingOnboarding();
    const tips = setupTips(snapshot, summary);
    const todo = tips.filter((tip) => tip.kind === 'todo');
    const ready = canQuote(summary, tips);
    const goTo = (tip: SetupTip) => router.push(tip.route as never);

    function openRequest(request: AssistanceRequest) {
        if (todo.length === 0) {
            router.push({
                pathname: `/assist/${request.id}` as never,
                params: {
                    requestId: request.id,
                    type: request.type,
                    assistanceType: request.assistanceType || 'towing',
                    title: request.title ?? '',
                    notes: request.notes || '',
                    car: request.car ?? '',
                    address: request.address ?? '',
                    budget: request.budget ?? '',
                    price: request.price || '',
                    distance: request.distance || '',
                    userId: request.userId || '',
                    zip: request.zip || '',
                    locationLat: request.locationLat ?? '',
                    locationLng: request.locationLng ?? '',
                    date: request.date || request.updatedAt || '',
                    status: request.status || '',
                },
            } as never);
            return;
        }
        appAlert(
            t('towingDashboard.requests.blockedTitle'),
            `${t('towingDashboard.requests.blockedIntro')}\n${todo.map((tip) => `• ${t(`towingDashboard.tips.${tip.key}.title`)}`).join('\n')}`,
            [
                { text: t('towingDashboard.requests.blockedFinish'), onPress: () => goTo(todo[0]) },
                { text: t('towingDashboard.requests.blockedClose'), style: 'secondary' },
            ],
            { tone: 'warning' },
        );
    }

    return { summary, tips, todo, ready, goTo, openRequest };
}
