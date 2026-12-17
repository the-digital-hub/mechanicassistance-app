import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import type { AssistanceRequest } from '@/lib/dao/interfaces';
import { locksmithSetupTips } from '@/lib/locksmith/setupTips';
import { canQuote, type SetupTip } from '@/lib/towing/setupTips';
import { useTowingOnboarding } from '@/lib/towing/useTowingOnboarding';
import { appAlert } from '@/lib/ui/appAlert';

/**
 * What stands between the locksmith and answering a request, the tow provider's gate with the locksmith's own setup: the tips (the same
 * state as the setup centre) and what happens when a request is tapped. The provider can always look at the requests; the impediment shows
 * only when they try to answer one, and only when something is still theirs to do. An account that only waits for the platform's review
 * (insurance in review) is not stopped: the request opens. Sending the application for review is not a requirement either: a locksmith
 * operates without it, so it stays a tip on the dashboard but never stops a request from opening. Read inside the locksmith provider, which
 * is what makes the setup the locksmith's.
 */
export function useLocksmithQuoteGate() {
    const router = useRouter();
    const { t } = useTranslation();
    const { snapshot, summary } = useTowingOnboarding();
    const tips = locksmithSetupTips(snapshot, summary);
    const todo = tips.filter((tip) => tip.kind === 'todo' && tip.key !== 'submit');
    const ready = canQuote(summary, tips);
    const goTo = (tip: SetupTip) => router.push(tip.route as never);

    function openRequest(request: AssistanceRequest) {
        if (todo.length === 0) {
            router.push({
                pathname: `/assist/${request.id}` as never,
                params: {
                    requestId: request.id,
                    type: request.type,
                    assistanceType: 'locksmith',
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
