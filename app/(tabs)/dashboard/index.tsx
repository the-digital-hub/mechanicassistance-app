import { SkeletonCards } from '@/components/ui/SkeletonCards';
import { EmptyRequestsCard } from '@/components/ui/EmptyRequestsCard';
import { useTabBarInset } from '@/components/ui/RoundedTabBar';
import { VehicleIdsRow } from '@/components/scheduled/ui';
import { HorizontalCards, MileageField, OwnerAttentionList, OwnerSectionTitle, OwnerSheet, RecentActivityList, AdditionalServiceRow, RequestAssistanceCta, RequestFilterChips, SheetOption, UpcomingCard, VehicleCareCard, type OwnerAttentionItem } from '@/components/dashboard/OwnerHomeBlocks';
import { AseCta, AttentionList, AvailabilityCard, EarnNudgeStrip, SectionTitle, TodayBlock, WeeklyEarnings, type AttentionItem } from '@/components/dashboard/MechanicHomeBlocks';
import { attentionKey, visibleAttention } from '@/lib/dashboard/attention';
import { groupRequests, type RequestGroup } from '@/lib/dashboard/requestGroups';
import { pendingRatings } from '@/lib/dashboard/pendingRatings';
import { userDAO } from '@/lib/dao/UserDAO';
import { useConfirmDeadlines } from '@/lib/dashboard/useConfirmDeadlines';
import { onSiteDAO } from '@/lib/dao/OnSiteDAO';
import { videoCallDAO } from '@/lib/dao/VideoCallDAO';
import { PendingRatings } from '@/components/dashboard/PendingRatings';
import { UndoToast } from '@/components/dashboard/UndoToast';
import { DismissRequestButton, ShowHiddenPill } from '@/components/dashboard/RequestDismiss';
import { useDismissedRequests } from '@/lib/requests/dismissed';
import type { AttentionSlide } from '@/components/dashboard/AttentionCard';
import { useAttentionState } from '@/lib/dashboard/useAttentionState';
import { clearDraft } from '@/lib/scheduled/draft';
import { useScheduledAttention } from '@/lib/scheduled/useScheduledAttention';
import { useMarketplaceFeed } from '@/lib/scheduled/useMarketplaceFeed';
import { JobOpeningsCard } from '@/components/dashboard/JobOpeningsCard';
import { JOBS_ENABLED } from '@/lib/jobs';
import { useJobAlerts, useJobOpenings } from '@/lib/jobs/hooks';
import { hasSentQuote, isOpenForQuotes, quotesWaiting } from '@/lib/scheduled/quotes';
import { ScheduledCardRows } from '@/components/scheduled/ScheduledCardRows';
import { VideoCallCardRows } from '@/components/dashboard/VideoCallCardRows';
import { ImmediateCardRows } from '@/components/dashboard/ImmediateCardRows';
import { ScheduledOfferPanel } from '@/components/scheduled/ScheduledOfferPanel';
import { requestWhenParts } from '@/lib/scheduled/provider';
import { connectDAO } from '@/lib/dao/ConnectDAO';
import { UserRequestCard } from '@/components/ui/UserRequestCard';
import { MechanicActiveJobCard } from '@/components/ui/MechanicActiveJobCard';
import { useAppointments, type Appointment } from '@/context/AppointmentsContext';
import { AddPhoneBanner } from '@/components/AddPhoneBanner';
import { useMechanicStatus } from '@/context/MechanicStatusContext';
import type { MechanicStatus } from '@/lib/dao/interfaces';
import { useSocket } from '@/context/SocketContext';
import { assistanceTypeRoute, codeFor, i18nKeyFor, iconFor, useAssistanceTypeCatalog } from '@/lib/assistance-types';
import { TIRE_CENTER_ENABLED } from '@/lib/tires/flag';
import { isLocksmithRequest } from '@/lib/locksmith/draft';
import { isTowingRequest } from '@/lib/towing/offers';
import { useUser } from '@/context/UserContext';
import { assistanceDAO } from '@/lib/dao/AssistanceDAO';
import { vehicleDAO } from '@/lib/dao/VehicleDAO';
import { AssistanceRequest, type AssistanceTypeCatalogItem, type Vehicle } from '@/lib/dao/interfaces';
import { translatedName } from '@/lib/i18n/catalogTranslations';
import { RequestIssueText } from '@/components/ui/RequestIssueText';
import { buildMechanicFeedFilters, feedCache } from '@/lib/mechanic-feed';
import { countCompletedToday } from '@/lib/dashboard/mechanicKpis';
import { useMechanicKpis } from '@/lib/dashboard/useMechanicKpis';
import { formatMoney } from '@/lib/payments/paymentSource';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { ClipboardList, FileText, RotateCcw, Calendar, Video, Zap, MapPin, Wrench, DollarSign, Clock, Car, Gauge, Lock, Power, CreditCard, AlertTriangle, Star, Briefcase, CheckCircle2, ChevronDown, ChevronRight, Inbox, ScanLine, Send, BadgePercent } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useScrollPressGuard } from '@/hooks/useScrollPressGuard';
import { ApiError } from '@/lib/api/types';
import { ActivityIndicator, Platform, ScrollView, Text, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { ImmediateOfferPanel } from '@/components/dashboard/ImmediateOfferPanel';
import { useOfferFromCard } from '@/hooks/useOfferFromCard';
import { useObdPending } from '@/hooks/useObdPending';
import { useMechanicTips, useOwnerTips } from '@/hooks/useMechanicTips';
import { ObdReportSheet } from '@/components/on-site/ObdReportSheet';
import { ReviewsSheet } from '@/components/profile/ReviewsSheet';
import { useProfileReviews } from '@/hooks/useProfileReviews';
import { ratingsFromAppointments } from '@/lib/reviews/fromAppointments';
import { splitJobTitle } from '@/lib/ui/jobTitle';
import { formatLocalDateTime } from '@/lib/video/videoCallTime';
import { appAlert } from '@/lib/ui/appAlert';
import { TYPE } from '@/lib/ui/type';
import { TowTruckIcon } from '@/components/icons/TowTruck';
import { VehicleTitle } from '@/components/ui/VehicleTitle';
import { MechanicStatusSheet } from '@/components/profile/MechanicStatusSheet';
import { KeyboardAwareScrollView } from '@/components/ui/KeyboardAwareScrollView';
import { localizedAddress } from '@/lib/ui/remoteAddress';
import { mechanicStatusChip, mechanicStatusColor } from '@/lib/mechanicStatusUi';
import { TowingDashboardView } from '@/components/towing/TowingDashboardView';
import { isLocksmithProvider, isTowProvider } from '@/lib/roles/activeRole';
import { LocksmithDashboardView } from '@/components/locksmith/LocksmithDashboardView';

/** Returns a translation key for the current time of day — resolve with t() at the call site. */
const getTimeGreetingKey = (): string => {
    const hour = new Date().getHours();
    if (hour >= 5 && hour < 12) return 'dashboard.greeting.morning';
    if (hour >= 12 && hour < 18) return 'dashboard.greeting.afternoon';
    return 'dashboard.greeting.night';
};


// Horizontal padding of the user dashboard.
const DASHBOARD_PADDING_X = 20;
// Technician request slider: card gap and how much of the next card peeks in.
// Each request is a full-width page: the gap equals the side padding so the next card stays out of sight until swiped.
const REQUEST_CARD_GAP = 24;

function StandardDashboardScreen() {
  const tabInset = useTabBarInset();
    const router = useRouter();
    const { scrollProps, guard } = useScrollPressGuard();
    const { t, i18n } = useTranslation();
    const { user, isLoading: isUserLoading } = useUser();
    const { types: assistanceTypes, languageId } = useAssistanceTypeCatalog();
    const { width: screenWidth } = useWindowDimensions();
    // Owner home: which sheet is open, the owner's vehicles and the mileage being edited.
    const [sheet, setSheet] = useState<'request' | 'vehicle' | 'mileage' | null>(null);
    const [vehicles, setVehicles] = useState<Vehicle[]>([]);
    // False until the first read: "no vehicle yet" must not be claimed before it is known.
    const [vehiclesLoaded, setVehiclesLoaded] = useState(false);
    const [vehicleId, setVehicleId] = useState<string | null>(null);
    const [mileageInput, setMileageInput] = useState('');
    const [savingMileage, setSavingMileage] = useState(false);
    const [mileageError, setMileageError] = useState<string | null>(null);
    const [requests, setRequests] = useState<AssistanceRequest[]>([]);
    const [isLoadingRequests, setIsLoadingRequests] = useState(true);
    // Declining hides the request right away and persists it server-side (the
    // feed stops returning it to this mechanic until the rejection expires). If
    // the call fails the request comes back.
    // Immediate requests are offered right from their card (no detail screen in between): one tap, one confirmation.
    const { startOffer, offerDialog } = useOfferFromCard();
    const [declinedIds, setDeclinedIds] = useState<Set<string>>(new Set());
    // The X on a card hides it until the app is opened again (shared with the Requests tab); the notice lets it be taken back right away.
    const dismissed = useDismissedRequests();
    const [hideUndo, setHideUndo] = useState<{ id: string; reqId: string } | null>(null);
    const handleDecline = (id: string) => {
        setDeclinedIds((prev) => new Set(prev).add(id));
        assistanceDAO.reject(id).catch(() => {
            setDeclinedIds((prev) => {
                const next = new Set(prev);
                next.delete(id);
                return next;
            });
        });
    };
    const [showStatusModal, setShowStatusModal] = useState(false);
    // The pending ratings open here, in the dashboard, one card per job to swipe through.
    const [ratingOpen, setRatingOpen] = useState(false);
    // The ratings behind the technician's average, opened from the Rating tile.
    const [reviewsOpen, setReviewsOpen] = useState(false);
    const { appointments, getActiveRequests, refresh: refreshAppointments, isLoading: isLoadingAppointments } = useAppointments();
    const profileReviews = useProfileReviews(reviewsOpen, ratingsFromAppointments(appointments, user?.role === 'mechanic'));
    // Confirming a finished service closes it: the rating of the technician is asked right then (the card stays in "Needs your attention"
    // if it is skipped). Armed by the confirm, it opens the ratings once the refreshed list has the service as completed.
    const [rateAfterConfirm, setRateAfterConfirm] = useState(false);
    useEffect(() => {
        if (!rateAfterConfirm) return undefined;
        if (pendingRatings(appointments, 'user').length > 0) {
            setRateAfterConfirm(false);
            setRatingOpen(true);
            return undefined;
        }
        const giveUp = setTimeout(() => setRateAfterConfirm(false), 10_000);
        return () => clearTimeout(giveUp);
    }, [rateAfterConfirm, appointments]);
    // The names of the customers still to rate, for the "Customers to rate" card (looked up once each).
    const [customerNames, setCustomerNames] = useState<Record<string, string>>({});
    // (and, for the owner, of the technicians: same card, the other person.)
    const customerIdsToRate = user?.role === 'mechanic'
        ? pendingRatings(appointments, 'mechanic').map((a) => a.userId).filter((x): x is string => !!x)
        : user?.role === 'user' ? pendingRatings(appointments, 'user').map((a) => a.mechanicId).filter((x): x is string => !!x) : [];
    const customerIdsKey = customerIdsToRate.join(',');
    useEffect(() => {
        let cancelled = false;
        customerIdsToRate.filter((id) => !(id in customerNames)).forEach((id) => {
            userDAO.getPublicProfile(id)
                .then((p) => { if (!cancelled) setCustomerNames((cur) => ({ ...cur, [id]: [p?.name, p?.surname ? `${String(p.surname).trim().charAt(0).toUpperCase()}.` : ''].filter(Boolean).join(' ') })); })
                .catch(() => undefined);
        });
        return () => { cancelled = true; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [customerIdsKey]);
    // The full-page spinner is only for the first load: a later refresh (e.g. after sending a rating) must not blank the dashboard
    // and take the open sheet with it.
    const loadedAppointmentsOnce = useRef(false);
    if (!isLoadingAppointments) loadedAppointmentsOnce.current = true;
    const jobsToday = countCompletedToday(appointments);
    const recentJobs = user?.role === 'mechanic'
        ? appointments.filter((a) => a.status === 'completed').sort((a, b) => (b.completedAt || b.updatedAt || '').localeCompare(a.completedAt || a.updatedAt || '')).slice(0, 3)
        : [];
    const { earnedToday, stats: mechanicStats, week, summary: earningsSummary } = useMechanicKpis(user?.role === 'mechanic', jobsToday);
    // The scanner report is uploaded from a sheet over the dashboard; once it changes, the reminder is checked again.
    const [obdSheetFor, setObdSheetFor] = useState<Appointment[] | null>(null);
    const [obdReload, setObdReload] = useState(0);
    const obdPending = useObdPending(appointments, user?.role === 'mechanic', obdReload);
    // The OBD reminder (push or inbox) lands here: once the pending visits are known, the report sheet opens on the one it names, with
    // the others a swipe away. The param is cleared when it opens, or after a while if nothing is pending (already uploaded).
    const { obd: obdParam } = useLocalSearchParams<{ obd?: string }>();
    useEffect(() => {
        if (!obdParam) return undefined;
        if (obdPending.length > 0) {
            const first = obdPending.find((a) => a.id === obdParam);
            setObdSheetFor(first ? [first, ...obdPending.filter((a) => a.id !== first.id)] : obdPending);
            router.setParams({ obd: undefined });
            return undefined;
        }
        const giveUp = setTimeout(() => router.setParams({ obd: undefined }), 10_000);
        return () => clearTimeout(giveUp);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [obdParam, obdPending]);
    // Hidden alerts and the collapsed state of "Needs your attention", kept per account and role.
    const attention = useAttentionState(user?.id ? `${user.role}:${user.id}` : undefined);
    // The notice with "Undo" right after hiding an alert.
    const [undo, setUndo] = useState<{ id: string; key: string } | null>(null);
    const hideAlert = (key: string) => {
        attention.dismiss(key);
        setUndo({ id: `${key}:${Date.now()}`, key });
    };
    const [activeJobsCollapsed, setActiveJobsCollapsed] = useState(false);
    const [requestsCollapsed, setRequestsCollapsed] = useState(false);
    const [careCollapsed, setCareCollapsed] = useState(false);
    const [recentCollapsed, setRecentCollapsed] = useState(false);
    const [recentJobsCollapsed, setRecentJobsCollapsed] = useState(false);
    // Which group of the owner's open requests is shown ('all' = every group, each under its own header).
    const [requestFilter, setRequestFilter] = useState<RequestGroup | 'all'>('all');
    const [requestTab, setRequestTab] = useState<'immediate' | 'scheduled' | 'video'>('immediate');
    const [requestPage, setRequestPage] = useState(0);
    // null until the Stripe payout account has been read; only a confirmed "cannot be paid yet" raises the alert.
    const [payoutsReady, setPayoutsReady] = useState<boolean | null>(null);
    useFocusEffect(
        useCallback(() => {
            if (user?.role !== 'mechanic') return;
            connectDAO.status().then((st) => setPayoutsReady(!!st.canReceiveTransfers)).catch(() => undefined);
        }, [user?.role]),
    );
    const { lastMessage } = useSocket();
    const marketplaceFeed = useMarketplaceFeed(user?.role === 'mechanic', lastMessage, user?.id);
    // Job openings near the technician: only for those who asked for the alerts (Settings → Notifications).
    const jobsOn = JOBS_ENABLED && user?.role === 'mechanic';
    const jobAlerts = useJobAlerts(jobsOn);
    const jobBoard = useJobOpenings(jobsOn && jobAlerts.on === true);
    // The tips (see hooks/useMechanicTips): what the profile lacks, then what the stage calls for (first offer, a lull); "not now" hides one a few days.
    const openRequestCount = [...requests, ...marketplaceFeed.items].filter((r) => !declinedIds.has(r.id) && !hasSentQuote(r) && isOpenForQuotes(r) && !dismissed.ids.has(r.id)).length;
    const mechanicTips = useMechanicTips(user, user?.role === 'mechanic', { appointments, openRequests: openRequestCount, completedCount: mechanicStats ? mechanicStats.completedCount : null });
    const ownerTips = useOwnerTips(user, user?.role === 'user', vehiclesLoaded ? vehicles.length : null, appointments);
    const weekdayName = (day: number) => new Date(2024, 0, 7 + day).toLocaleDateString(i18n.language, { weekday: 'long' });
    const tipTexts = (root: string, tip: { i18n: string; params?: { count?: number; day?: number; amount?: string } }) => {
        const params = { count: tip.params?.count, day: tip.params?.day != null ? weekdayName(tip.params.day) : undefined, amount: tip.params?.amount };
        return { label: t(`${root}.${tip.i18n}.label`, params), text: t(`${root}.${tip.i18n}.text`, params) };
    };
    const scheduledAttention = useScheduledAttention(user?.role === 'user', user?.id, getActiveRequests(), lastMessage);
    // Services waiting for the owner's confirmation: when each confirms by itself, and the one being confirmed from the alert.
    const confirmDeadlines = useConfirmDeadlines(user?.role === 'user' ? getActiveRequests().filter((r) => r.status === 'awaiting_confirmation') : []);
    const [confirmingId, setConfirmingId] = useState<string | null>(null);
    const { mechanicStatus, setMechanicStatus, isUpdatingStatus } = useMechanicStatus();

    const getStatusStyles = () => mechanicStatusChip(mechanicStatus);

    const getStatusLabel = () => {
        if (mechanicStatus === 'available') return t('dashboard.mechanic.status.available.label');
        if (mechanicStatus === 'busy') return t('dashboard.mechanic.status.busy.label');
        return t('dashboard.mechanic.status.offline.label');
    };

    const getStatusColor = mechanicStatusColor;

    const statusOptions: Array<{ id: MechanicStatus; label: string; description: string }> = [
        {
            id: 'available',
            label: t('dashboard.mechanic.status.available.label'),
            description: t('dashboard.mechanic.status.available.description')
        },
        {
            id: 'busy',
            label: t('dashboard.mechanic.status.busy.label'),
            description: t('dashboard.mechanic.status.busy.description')
        },
        {
            id: 'offline',
            label: t('dashboard.mechanic.status.offline.label'),
            description: t('dashboard.mechanic.status.offline.description')
        },
    ];

    const styles = getStatusStyles();

    // Relative time for request cards. The backend may send `date` or `updatedAt`;
    // if neither is a parseable timestamp we fall back to "just now" rather than
    // showing a broken value.
    const formatTimeAgo = (raw?: string) => {
        if (!raw) return t('dashboard.timeAgo.justNow');
        const then = new Date(raw).getTime();
        if (isNaN(then)) return t('dashboard.timeAgo.justNow');
        const mins = Math.floor((Date.now() - then) / 60000);
        if (mins < 1) return t('dashboard.timeAgo.justNow');
        if (mins < 60) return t('dashboard.timeAgo.minutes', { count: mins });
        const hours = Math.floor(mins / 60);
        if (hours < 24) return t('dashboard.timeAgo.hours', { count: hours });
        const days = Math.floor(hours / 24);
        return t('dashboard.timeAgo.days', { count: days });
    };

    // Mechanic-only feed. The user's own requests come from AppointmentsContext
    // (see activeRequests below), which already merges assistance_requests with
    // appointments and keeps the appointment's status when both exist.
    // The spinner is only for the first load. A refetch (status change, socket
    // event) keeps the current list on screen until the new one lands, instead
    // of swapping it for a spinner and back — that read as the screen flashing.
    const hasLoadedRequests = useRef(false);
    const loadRequests = async () => {
        if (!user?.id || user.role !== 'mechanic') {
            setIsLoadingRequests(false);
            return;
        }
        if (!hasLoadedRequests.current) setIsLoadingRequests(true);
        try {
            // Same filters as the assist tab, so one account cannot see two
            // different feeds. Falls back to no geo filter if location
            // permission is denied.
            const data = await assistanceDAO.getAll(await buildMechanicFeedFilters());
            setRequests(data);
            if (user?.id) { feedCache.userId = user.id; feedCache.items = data; }
            hasLoadedRequests.current = true;
        } catch (error) {
            console.error('Failed to load assistance requests', error);
        } finally {
            setIsLoadingRequests(false);
        }
    };

    useFocusEffect(
        useCallback(() => {
            if (!user) return;
            if (user.role === 'mechanic') {
                loadRequests();
            } else {
                refreshAppointments();
            }
        }, [user?.id, user?.addresses])
    );

    // Owner only: the vehicles behind the care card. Reloaded on focus so a vehicle added
    // from the wizard shows up when the owner comes back.
    useFocusEffect(
        useCallback(() => {
            if (user?.role !== 'user' || !user.id) return;
            vehicleDAO.getByUser(user.id).then((list) => { setVehicles(list); setVehiclesLoaded(true); }).catch(() => undefined);
        }, [user?.role, user?.id]),
    );

    // Live updates: a new request broadcast to mechanics, or any status change,
    // triggers a refetch so the feed stays current without leaving the screen.
    // 'socket_connect' is included because server events are ephemeral: one
    // broadcast while this socket was down is never replayed, so the reconnect
    // itself has to be what re-syncs the feed.
    useEffect(() => {
        if (!lastMessage || !user?.id) return;
        if (['new_request', 'assistance_update', 'appointment_update', 'socket_connect', 'app_resumed'].includes(lastMessage.type)) {
            loadRequests();
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [lastMessage]);

    // Going available again: refetch so every request nobody took while the
    // mechanic was away is on screen right away.
    useEffect(() => {
        if (mechanicStatus === 'available' && user?.role === 'mechanic') loadRequests();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [mechanicStatus]);

    useEffect(() => {
        if (!isUserLoading && !user) {
            // Back to the entry route, which decides: resume a registration left half-way, or onboarding.
            router.replace('/entry');
        }
    }, [isUserLoading, user, router]);

    if (isUserLoading) {
        return (
            <View className="flex-1 bg-white" style={{ padding: 20 }}>
                <SkeletonCards count={3} />
            </View>
        );
    }

    // Dashboard for mechanics
    if (user?.role === 'mechanic') {
        const statusOptions: Array<{ id: MechanicStatus; label: string; description: string; color: string }> = [
            { id: 'available', label: t('dashboard.mechanic.status.available.label'), description: t('dashboard.mechanic.status.available.description'), color: '#10B981' },
            { id: 'busy', label: t('dashboard.mechanic.status.busy.label'), description: t('dashboard.mechanic.status.busy.description'), color: '#F97316' },
            { id: 'offline', label: t('dashboard.mechanic.status.offline.label'), description: t('dashboard.mechanic.status.offline.description'), color: '#9CA3AF' },
        ];
        // Accepted onward: pending/offered rows are requests still being bid on, not jobs.
        const activeJobs = getActiveRequests().filter((a) => a.status !== 'pending' && a.status !== 'offered');

        const tabOf = (r: AssistanceRequest): 'immediate' | 'scheduled' | 'video' =>
            r.type === 'videocall' ? 'video' : r.type === 'scheduled' ? 'scheduled' : 'immediate';
        // A scheduled request already quoted by this technician is no longer "new": it lives under Your quotes.
        const requestCandidates = [...requests, ...marketplaceFeed.items].filter((r) => !declinedIds.has(r.id) && !hasSentQuote(r) && isOpenForQuotes(r));
        const openRequests = requestCandidates.filter((r) => !dismissed.ids.has(r.id));
        const hiddenRequestCount = requestCandidates.length - openRequests.length;
        const waitingQuotes = quotesWaiting(marketplaceFeed.items);
        // Only the types that have requests get a tab.
        const requestTabs = (['immediate', 'scheduled', 'video'] as const)
            .map((id) => ({
                id,
                label: t(`dashboard.mechanic.tabs.${id}`),
                count: openRequests.filter((r) => tabOf(r) === id).length,
            }))
            .filter((tab) => tab.count > 0);
        // Land on a tab that has requests when the chosen one is empty.
        const activeTab = requestTabs.find((x) => x.id === requestTab)?.count
            ? requestTab
            : requestTabs.find((x) => x.count > 0)?.id ?? requestTab;
        const visibleRequests = openRequests.filter((r) => tabOf(r) === activeTab);
        // Still loading the first time: hide the whole section (with nothing to show it holds the empty card).
        const multiRequests = visibleRequests.length > 1;
        const requestPageIdx = Math.min(requestPage, Math.max(0, visibleRequests.length - 1));
        // Same width as a single request: screen minus the 20px side margins.
        const requestCardWidth = screenWidth - 40;
        const showRequests = !isLoadingRequests;

        const attentionItems: AttentionItem[] = [];
        if (payoutsReady === false) {
            attentionItems.push({
                id: 'payouts', setup: true, tone: 'amber', icon: CreditCard,
                title: t('dashboard.mechanic.attention.payouts.title'),
                sub: t('dashboard.mechanic.attention.payouts.sub'),
                cta: t('dashboard.mechanic.attention.payouts.cta'),
                onPress: () => router.push('/payments'),
            });
        }
        // One job inside an alert (a page of its slider): the issue in bold and the vehicle under it.
        const jobSlide = (job: { id: string; title?: string; car?: string; assistanceType?: string; type?: string }, extra?: Partial<AttentionSlide>): AttentionSlide => {
            // A job with no title of its own (a held offer) says what kind of assistance it is instead of an empty line.
            const kind = String(job.assistanceType ?? job.type ?? '').toLowerCase();
            const kindLabel = ['immediate', 'scheduled', 'videocall', 'accident'].includes(kind) ? t(`appointments.detail.types.${kind}`) : '';
            return {
            id: job.id,
            title: splitJobTitle(job.title ?? '').main || job.title || kindLabel,
            sub: job.car || undefined,
            ...extra,
            };
        };
    // A closed visit without its scanner report: the one thing worth reminding about here (the unread count is already on the bell).
        if (obdPending.length > 0) {
            attentionItems.push({
                id: 'obd', signature: `obd:${obdPending.map((a) => a.id).join(',')}`, tone: 'amber', icon: ScanLine,
                title: t('dashboard.mechanic.attention.obd.title', { count: obdPending.length }),
                count: obdPending.length > 1 ? obdPending.length : undefined,
                sub: t('dashboard.mechanic.attention.obd.sub'),
                slides: obdPending.map((a) => jobSlide(a)),
                cta: t('dashboard.mechanic.attention.obd.cta'),
                // The report is uploaded right here, from below: no trip to the close-out page with the payment and the rest.
                onPress: () => setObdSheetFor(obdPending),
            });
        }

        // Quotes sent on scheduled requests, waiting for the customer: with the time left, so the request does not look untouched.
        if (waitingQuotes.length > 0) {
            attentionItems.push({
                id: 'quotes-waiting', signature: `quotes-waiting:${waitingQuotes.map((r) => r.id).join(',')}`, tone: 'blue', icon: Send,
                title: t('dashboard.mechanic.attention.quotesWaiting.title', { count: waitingQuotes.length }),
                count: waitingQuotes.length > 1 ? waitingQuotes.length : undefined,
                sub: t('dashboard.mechanic.attention.quotesWaiting.sub'),
                // One page per quote, each with the time that customer has left.
                slides: waitingQuotes.map((q) => jobSlide(q, q.offersCloseAt ? { timer: { deadline: q.offersCloseAt, urgentUnderMinutes: 120, label: (time: string) => t('scheduledProvider.quoteCard.decides', { time }) } } : undefined)),
                cta: t('dashboard.mechanic.attention.quotesWaiting.cta'),
                onPress: () => router.push({ pathname: '/(tabs)/assist', params: { filter: 'quotes' } } as never),
            });
        }

        // Offers this technician sent that the customer has not answered yet: the hold ticks here, so it does not have to be found in Appointments.
        const heldOffers = appointments.filter((a) => a.status === 'offered' && !!a.offerExpiresAt && Date.parse(a.offerExpiresAt) > Date.now());
        if (heldOffers.length > 0) {
            // The one that runs out first comes first.
            const heldSorted = [...heldOffers].sort((x, y) => Date.parse(x.offerExpiresAt as string) - Date.parse(y.offerExpiresAt as string));
            attentionItems.push({
                id: 'held-offers', signature: `held-offers:${heldOffers.map((a) => a.id).join(',')}`, tone: 'amber', icon: Clock,
                title: t('dashboard.mechanic.attention.heldOffers.title', { count: heldOffers.length }),
                count: heldOffers.length > 1 ? heldOffers.length : undefined,
                sub: t('dashboard.mechanic.attention.heldOffers.sub'),
                slides: heldSorted.map((a) => jobSlide(a, { timer: { deadline: a.offerExpiresAt as string, urgentUnderMinutes: 1, label: (time: string) => t('dashboard.attention.timer.offer', { time }) } })),
                cta: t('dashboard.mechanic.attention.heldOffers.cta'),
                onPress: () => router.push({ pathname: '/(tabs)/appointments', params: { tab: 'pending' } } as never),
            });
        }

        // Ratings still owed stay here until they are given: the customers of recent finished jobs.
        const toRate = pendingRatings(appointments, 'mechanic');
        if (toRate.length > 0) {
            attentionItems.push({
                id: 'rate', signature: `rate:${toRate.map((a) => a.id).join(',')}`, tone: 'blue', icon: Star,
                title: t('dashboard.mechanic.attention.rate.title'),
                count: toRate.length,
                // One page per finished job: the customer's name in bold and the kind of assistance it was under it (the header already says
                // "Customers to rate").
                slides: toRate.map((a) => {
                    const kind = String(a.assistanceType ?? a.type ?? '').toLowerCase();
                    const kindLabel = ['immediate', 'scheduled', 'videocall', 'accident'].includes(kind) ? t(`appointments.detail.types.${kind}`) : '';
                    const name = a.userId ? customerNames[a.userId] : '';
                    // The day it was done, in brackets next to the kind of assistance.
                    const done = new Date(a.completedAt ?? a.updatedAt ?? '');
                    const day = isNaN(done.getTime()) ? '' : done.toLocaleDateString(i18n.language, { month: 'short', day: 'numeric' });
                    const kindWithDay = kindLabel && day ? `${kindLabel} (${day})` : kindLabel;
                    return { ...jobSlide(a), title: name || kindWithDay || jobSlide(a).title, sub: name ? kindWithDay || jobSlide(a).sub : t('dashboard.mechanic.attention.rate.sub') };
                }),
                cta: t('dashboard.mechanic.attention.rate.cta'),
                // They open right here: a card per customer, side by side.
                onPress: () => setRatingOpen(true),
            });
        }

        // What is waiting on the jobs (scanner reports, ratings, offers, quotes) is what matters here: a setting such as the payouts steps aside
        // while any of those is showing, and comes back when nothing about the jobs is waiting, so the area stays small.
        const shownAll = visibleAttention(attentionItems, attention.dismissed);
        const shownAttention = shownAll.some((i) => !i.setup) ? shownAll.filter((i) => !i.setup) : shownAll;
        // What was hidden (alerts that still apply), to bring back.
        const hiddenAttention = attentionItems.filter((i) => attention.dismissed.has(attentionKey(i)));

        return (
            <View className="flex-1">
                <KeyboardAwareScrollView {...scrollProps} style={{ backgroundColor: '#F6F8FC' }} contentContainerStyle={{ paddingBottom: 40 + tabInset }}>
                    <View className="px-[20px] pt-4">
                    {/* Section Badge */}
                    <View style={{ marginTop: 18 }}>
                      <View className="flex-row items-center gap-1.5 mb-4 px-2.5 py-1 rounded-full" style={{ backgroundColor: '#E9F1FF', alignSelf: 'flex-start' }}>
                        <View className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: '#0047AB' }} />
                        <Text className="text-blue-600 font-outfit-semibold text-xs tracking-widest">
                            {t(getTimeGreetingKey())}
                        </Text>
                    </View>
                    </View>

                    {/* Title */}
                    <Text className="text-gray-900 font-outfit-bold mb-3" style={TYPE.screenTitle}>
                        {t('dashboard.mechanic.readyToWork')}{user?.name ? `, ${user.name.split(' ')[0]}` : ''}
                    </Text>

                    {/* The day at a glance, as pills with an icon (what the sections below hold), not a loose sentence. */}
                    <View className="flex-row flex-wrap mb-8" style={{ gap: 8 }} testID="dashboard-summary">
                        {[
                            activeJobs.length > 0 ? { key: 'jobs', Icon: Briefcase, text: t('dashboard.mechanic.summaryJobs', { count: activeJobs.length }) } : null,
                            openRequests.length > 0 ? { key: 'requests', Icon: Inbox, text: t('dashboard.mechanic.summaryRequests', { count: openRequests.length }) } : null,
                        ]
                            .filter((x): x is { key: string; Icon: typeof Briefcase; text: string } => !!x)
                            .concat(activeJobs.length === 0 && openRequests.length === 0 && shownAll.length === 0 ? [{ key: 'clear', Icon: CheckCircle2, text: t('dashboard.mechanic.summaryEmpty') }] : [])
                            .map(({ key, Icon, text }) => (
                                <View
                                    key={key}
                                    className="flex-row items-center"
                                    style={{ gap: 8, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 100, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E4EAF5' }}
                                >
                                    <Icon size={16} color={key === 'clear' ? '#10B981' : '#1E56E3'} />
                                    <Text className="font-outfit-bold" style={{ fontSize: 14, color: '#0B1530' }}>{text}</Text>
                                </View>
                            ))}
                    </View>

                    <AddPhoneBanner className="mb-6" />

                    {/* Not Available: no new requests reach the technician, so offer the one tap that fixes it. */}
                    {mechanicStatus !== 'available' && (
                        <View
                            className="mb-6 p-4 rounded-2xl"
                            style={{ backgroundColor: '#FFF7ED', borderWidth: 1, borderColor: '#FED7AA', gap: 10 }}
                            testID="dashboard-go-online"
                        >
                            {/* The words get the whole width; a small button goes under them (aligned with the text), instead of squeezing them into a narrow column. */}
                            <View className="flex-row items-start" style={{ gap: 12 }}>
                                <View className="items-center justify-center" style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: '#FFEDD5' }}>
                                    <Power size={20} color="#EA580C" />
                                </View>
                                <View className="flex-1" style={{ minWidth: 0 }}>
                                    <Text className="font-outfit-semibold text-[15px]" style={{ color: '#7C2D12' }}>
                                        {mechanicStatus === 'busy' ? t('dashboard.mechanic.goOnline.busyTitle') : t('dashboard.mechanic.goOnline.offlineTitle')}
                                    </Text>
                                    <Text className="font-outfit-regular mt-0.5" style={{ ...TYPE.helper, color: '#9A3412' }}>
                                        {t('dashboard.mechanic.goOnline.message')}
                                    </Text>
                                </View>
                            </View>
                            <TouchableOpacity
                                onPress={() => { setMechanicStatus('available').catch(() => undefined); }}
                                disabled={isUpdatingStatus}
                                activeOpacity={0.85}
                                className="items-center justify-center self-start"
                                style={{ minHeight: 40, minWidth: 40, paddingHorizontal: 18, borderRadius: 14, backgroundColor: '#1E56E3', marginLeft: 52, opacity: isUpdatingStatus ? 0.6 : 1 }}
                                accessibilityRole="button"
                                testID="dashboard-go-online-button"
                            >
                                {isUpdatingStatus ? (
                                    <ActivityIndicator color="#FFFFFF" />
                                ) : (
                                    <Text className="font-outfit-bold text-white" style={{ fontSize: 14, lineHeight: 20 }}>{t('dashboard.mechanic.goOnline.action')}</Text>
                                )}
                            </TouchableOpacity>
                        </View>
                    )}

                    {/* Active jobs — otherwise only reachable from the Appointments tab */}
                    {activeJobs.length > 0 && (
                        <View className="mb-4">
                            {/* Same header as New requests: the title with its count, and a line under it; tapping it folds the section. */}
                            <TouchableOpacity onPress={() => setActiveJobsCollapsed((v) => !v)} activeOpacity={0.7} accessibilityRole="button" accessibilityState={{ expanded: !activeJobsCollapsed }} className="mb-3.5" testID="active-jobs-header">
                                <View className="flex-row items-center" style={{ gap: 8 }}>
                                    <Text className="font-outfit-bold flex-shrink" style={{ ...TYPE.section, color: '#0B1530' }} numberOfLines={1}>
                                        {t('dashboard.mechanic.activeJob.title', { count: activeJobs.length })}
                                    </Text>
                                    <View className="items-center justify-center" style={{ minWidth: 24, height: 24, paddingHorizontal: 7, borderRadius: 12, backgroundColor: '#E3ECFD' }} testID="active-jobs-count">
                                        <Text className="font-outfit-bold" style={{ fontSize: 13, lineHeight: 16, color: '#1E56E3' }}>{activeJobs.length}</Text>
                                    </View>
                                    {activeJobsCollapsed ? <ChevronRight size={18} color="#8C96AE" /> : <ChevronDown size={18} color="#8C96AE" />}
                                </View>
                                <Text className="font-outfit-regular" style={{ fontSize: 14, lineHeight: 20, color: '#6B7490' }}>
                                    {t('dashboard.mechanic.activeJob.caption', { count: activeJobs.length })}
                                </Text>
                            </TouchableOpacity>
                            {!activeJobsCollapsed && activeJobs.map((job) => (
                                <MechanicActiveJobCard key={job.id} appointment={job} />
                            ))}
                        </View>
                    )}

                    {/* Availability: only when the technician is NOT online (with the go-online alert above). While available the
                        header pill already shows it and changes it, so the card would only repeat it. */}
                    {mechanicStatus !== 'available' && (
                    <View className="mb-6">
                        <AvailabilityCard
                            title={t('dashboard.mechanic.availableToProvide')}
                            liveLabel={t('dashboard.mechanic.live')}
                            status={mechanicStatus}
                            options={statusOptions.map(({ id, label }) => ({ id, label }))}
                            description={mechanicStatus === 'busy' ? t('dashboard.mechanic.descBusy') : t('dashboard.mechanic.descOffline')}
                            disabled={isUpdatingStatus}
                            onChange={(next) => { setMechanicStatus(next).catch(() => undefined); }}
                        />
                    </View>
                    )}

                    {showRequests && (
                        <View className="mb-2">
                            {/* New requests: the title with how many there are; the caption says what the tabs do, or, with a single kind, what is waiting. */}
                            <View className="flex-row items-center mb-3.5" style={{ gap: 12 }}>
                                <TouchableOpacity className="flex-1" style={{ minWidth: 0 }} onPress={() => setRequestsCollapsed((v) => !v)} activeOpacity={0.7} accessibilityRole="button" accessibilityState={{ expanded: !requestsCollapsed }} testID="requests-header">
                                    <View className="flex-row items-center" style={{ gap: 8 }}>
                                        <Text className="font-outfit-bold flex-shrink" style={{ ...TYPE.section, color: '#0B1530' }} numberOfLines={1}>
                                            {t('dashboard.mechanic.newRequestsTitle')}
                                        </Text>
                                        {openRequests.length > 0 ? (
                                            <View className="items-center justify-center" style={{ minWidth: 24, height: 24, paddingHorizontal: 7, borderRadius: 12, backgroundColor: '#E3ECFD' }} testID="requests-count">
                                                <Text className="font-outfit-bold" style={{ fontSize: 13, lineHeight: 16, color: '#1E56E3' }}>{openRequests.length}</Text>
                                            </View>
                                        ) : null}
                                        {requestsCollapsed ? <ChevronRight size={18} color="#8C96AE" /> : <ChevronDown size={18} color="#8C96AE" />}
                                    </View>
                                    {openRequests.length === 0 && hiddenRequestCount === 0 ? null : (
                                        <Text className="font-outfit-regular" style={{ fontSize: 14, lineHeight: 20, color: '#6B7490' }}>
                                            {openRequests.length === 0 && hiddenRequestCount > 0 ? t('dashboard.mechanic.allHiddenCaption') : requestTabs.length > 1 ? t('dashboard.mechanic.typeCaption') : t('dashboard.mechanic.waitingCaption', { count: openRequests.length })}
                                        </Text>
                                    )}
                                </TouchableOpacity>
                                <ShowHiddenPill count={hiddenRequestCount} onPress={dismissed.restoreAll} />
                            </View>
                            {!requestsCollapsed ? (<>
                            {/* The tabs only separate kinds: with one kind there is nothing to choose, so no lone tab. */}
                            {requestTabs.length > 1 ? (
                                <RequestFilterChips
                                    chips={requestTabs}
                                    selected={activeTab}
                                    onSelect={(id) => { setRequestTab(id); setRequestPage(0); }}
                                />
                            ) : null}

                            {/* Nothing open and nothing hidden: the empty card (the same as the tow provider's). */}
                            {openRequests.length === 0 && hiddenRequestCount === 0 ? (
                                <EmptyRequestsCard
                                    testID="requests-empty"
                                    title={t('dashboard.mechanic.emptyFeedTitle')}
                                    body={t(mechanicStatus === 'available' ? 'dashboard.mechanic.emptyFeedHint' : 'dashboard.mechanic.emptyFeedOffline')}
                                    listeningLabel={mechanicStatus === 'available' ? t('dashboard.mechanic.emptyFeedListening') : null}
                                />
                            ) : null}

                            {/* Requests List */}
                        {(() => {
                            const cards = visibleRequests.map((request) => {
                                const iconType = request.type === 'videocall' ? 'video' : request.type === 'scheduled' ? 'scheduled' : 'urgent';
                                const iconBgColor = iconType === 'urgent' ? '#FBEDED' : iconType === 'scheduled' ? '#EDE9FE' : '#DBEAFE';
                                const iconColor = iconType === 'urgent' ? '#CF6B6B' : iconType === 'scheduled' ? '#7C3AED' : '#0047AB';
                                const serviceTypeLabel = request.type === 'videocall' ? t('requestAssistance.header.videoCall') : request.type === 'scheduled' ? t('requestAssistance.header.scheduled') : t('requestAssistance.header.immediate');
                                const badge = request.type === 'immediate' ? t('dashboard.mechanic.urgent') : null;

                                // Hide the street; show only city/state (+ zip) once.
                                const addressParts = String(localizedAddress(request.address, t) || '').split(',').map((p) => p.trim()).filter(Boolean);
                                // Scheduled: the wanted days and hours, read from the request's notes.
                                const whenParts = request.type === 'scheduled' ? requestWhenParts(request.notes, request.date, i18n.language) : null;
                                const cityLine = addressParts.length > 1
                                    ? `${addressParts.slice(1).join(', ')}${request.zip ? ` · ${request.zip}` : ''}`
                                    : String(localizedAddress(request.address, t) || '');

                                const cardShadow = {
                                    shadowColor: '#0E2F8A',
                                    shadowOffset: { width: 0, height: 4 },
                                    shadowOpacity: 0.08,
                                    shadowRadius: 8,
                                    elevation: 6,
                                };

                                return (
                                    <View key={request.id} className="mb-2" style={multiRequests ? { width: requestCardWidth } : undefined}>
                                        {/* Combined Card: header + details */}
                                        <View className="bg-white rounded-3xl mb-3" style={cardShadow}>
                                            {/* Header Row: service type + urgency + time */}
                                            <View className="p-5 flex-row items-center border-b border-gray-100">
                                                <View
                                                    className="w-14 h-14 rounded-2xl items-center justify-center mr-4"
                                                    style={{ backgroundColor: iconBgColor }}
                                                >
                                                    {iconType === 'video' ? (
                                                        <Video size={26} color={iconColor} />
                                                    ) : iconType === 'scheduled' ? (
                                                        <Calendar size={26} color={iconColor} />
                                                    ) : (
                                                        <Zap size={26} color={iconColor} fill={iconColor} />
                                                    )}
                                                </View>
                                                <View className="flex-1">
                                                    <View className="flex-row items-center gap-2">
                                                        <Text className="text-gray-900 font-outfit-bold text-lg" style={{ flexShrink: 1 }} numberOfLines={1}>
                                                            {serviceTypeLabel}
                                                        </Text>
                                                    </View>
                                                    <View className="flex-row items-center mt-1" style={{ gap: 8 }}>
                                                        <View className="flex-row items-center gap-1">
                                                            <Clock size={13} color="#9CA3AF" />
                                                            <Text className="text-gray-500 font-outfit-regular text-sm">{formatTimeAgo(request.date || request.updatedAt)}</Text>
                                                        </View>
                                                        {badge && (
                                                            <View className="px-2 py-0.5 rounded-md" style={{ backgroundColor: '#FBEDED' }}>
                                                                <Text className="font-outfit-bold text-[12px] tracking-widest" style={{ color: '#CF6B6B' }}>
                                                                    {badge}
                                                                </Text>
                                                            </View>
                                                        )}
                                                    </View>
                                                </View>
                                                <DismissRequestButton onPress={() => { dismissed.dismiss(request.id); setHideUndo({ id: `${request.id}:${Date.now()}`, reqId: request.id }); }} />
                                            </View>

                                            {request.type === 'scheduled' ? <ScheduledCardRows request={request} when={whenParts} /> : request.type === 'videocall' ? <VideoCallCardRows request={request} /> : request.type === 'immediate' ? <ImmediateCardRows request={request} /> : (
                                            <>
                                            {/* Budget */}
                                            <View className="flex-row items-center px-5 py-4 border-b border-gray-100">
                                                <View className="w-11 h-11 rounded-xl justify-center items-center mr-4" style={{ backgroundColor: '#E9F1FF' }}>
                                                    <DollarSign size={20} color="#0047AB" />
                                                </View>
                                                <View className="flex-1">
                                                    <Text className="font-outfit-semibold text-xs tracking-widest text-[#6B7490] mb-0.5">{t('dashboard.mechanic.budget')}</Text>
                                                    <Text className="font-outfit-bold text-base text-gray-900">
                                                        {request.price ? `$${request.price}` : request.budget || t('dashboard.mechanic.priceCalculating')}
                                                    </Text>
                                                </View>
                                            </View>

                                            {/* Vehicle */}
                                            <View className="flex-row items-center px-5 py-4 border-b border-gray-100">
                                                <View className="w-11 h-11 rounded-xl justify-center items-center mr-4" style={{ backgroundColor: '#E9F1FF' }}>
                                                    <Car size={20} color="#0047AB" />
                                                </View>
                                                <View className="flex-1">
                                                    <Text className="font-outfit-semibold text-xs tracking-widest text-[#6B7490] mb-0.5">{t('dashboard.mechanic.vehicle')}</Text>
                                                    <Text className="font-outfit-bold text-base text-gray-900">{request.car}</Text>
                                                </View>
                                            </View>

                                            {/* How drivable the vehicle is */}
                                            {request.vehicleCondition && iconType !== 'video' ? (
                                                <View className="flex-row items-center px-5 py-4 border-b border-gray-100">
                                                    <View className="w-11 h-11 rounded-xl justify-center items-center mr-4" style={{ backgroundColor: '#E9F1FF' }}>
                                                        <Gauge size={20} color="#0047AB" />
                                                    </View>
                                                    <View className="flex-1">
                                                        <Text className="font-outfit-semibold text-xs tracking-widest text-[#6B7490] mb-0.5">{t('appointments.list.card.rows.condition').toUpperCase()}</Text>
                                                        <Text className="font-outfit-bold text-base text-gray-900">{t(`requestAssistance.vehicleInformation.condition.${request.vehicleCondition}`, { defaultValue: request.vehicleCondition })}</Text>
                                                    </View>
                                                </View>
                                            ) : null}

                                            {/* Assistance needed */}
                                            <View className={`flex-row items-center px-5 py-4 ${iconType === 'video' ? '' : 'border-b border-gray-100'}`}>
                                                <View className="w-11 h-11 rounded-xl justify-center items-center mr-4" style={{ backgroundColor: '#E9F1FF' }}>
                                                    <Wrench size={20} color="#0047AB" />
                                                </View>
                                                <View className="flex-1">
                                                    <Text className="font-outfit-semibold text-xs tracking-widest text-[#6B7490] mb-0.5">{t('dashboard.mechanic.assistanceNeeded')}</Text>
                                                    <RequestIssueText requestId={request.id} fallback={request.notes || request.title} className="font-outfit-bold text-base text-gray-900" />
                                                </View>
                                            </View>

                                            {/* Scheduled: when it is wanted, the days on one line and the hours on the next, apart from the service. */}

                                            {whenParts && (

                                            <View className="flex-row items-center px-5 py-4 border-b border-gray-100">

                                                <View className="w-11 h-11 rounded-xl justify-center items-center mr-4" style={{ backgroundColor: '#E9F1FF' }}>

                                                    <Calendar size={20} color="#0047AB" />

                                                </View>

                                                <View className="flex-1">

                                                    <Text className="font-outfit-semibold text-xs tracking-widest text-[#6B7490] mb-0.5">{t('appointments.list.card.rows.when')}</Text>

                                                    {whenParts.days ? <Text className="font-outfit-bold text-base text-gray-900">{whenParts.days}</Text> : null}

                                                    {whenParts.window ? <Text className="font-outfit-bold text-base text-gray-900">{whenParts.window}</Text> : whenParts.startTime ? <Text className="font-outfit-bold text-base text-gray-900">{t('scheduledProvider.startingAt', { time: whenParts.startTime })}</Text> : null}

                                                </View>

                                            </View>

                                            )}


                                            </>
                                            )}

                                            {/* Address (blurred street, city/state shown) — none for a remote video call */}
                                            {iconType !== 'video' && request.type !== 'scheduled' && (
                                            <View className="flex-row px-5 py-4">
                                                <View className="w-11 h-11 rounded-xl justify-center items-center mr-4" style={{ backgroundColor: '#E9F1FF' }}>
                                                    <Lock size={20} color="#0047AB" />
                                                </View>
                                                <View className="flex-1">
                                                    <Text className="font-outfit-semibold text-xs tracking-widest text-[#6B7490] mb-1.5">{t('dashboard.mechanic.address')}</Text>
                                                    <View className="h-4 rounded-md mb-1.5" style={{ backgroundColor: '#E5E7EB', width: '75%' }} />
                                                    <Text className="font-outfit-bold text-base text-gray-900">{cityLine}</Text>
                                                    <Text className="font-outfit-regular text-sm text-[#6B7490] mt-0.5">{t('dashboard.mechanic.addressUnlock')}</Text>
                                                </View>
                                            </View>
                                            )}

                                            {/* Immediate: the zone, distance and ETA and "Send offer" are on the card itself; the rest keeps the detail screen. */}
                                            {request.type === 'immediate' || request.type === 'videocall' ? (
                                                <ImmediateOfferPanel request={request} onSend={guard(startOffer)} />
                                            ) : request.type === 'scheduled' ? (
                                                <ScheduledOfferPanel request={request} onSend={guard(() => router.push({ pathname: '/assist/scheduled-request' as never, params: { requestId: request.id, quote: '1' } }))} />
                                            ) : (
                                            <View className="gap-2 px-5 py-4 border-t border-gray-100">
                                                <TouchableOpacity
                                                    onPress={guard(() => router.push({
                                                        pathname: (request.type === 'scheduled' ? '/assist/scheduled-request' : `/assist/${request.id}`) as any,
                                                        params: {
                                                            requestId: request.id,
                                                            type: request.type,
                                                            assistanceType: request.assistanceType || '',
                                                            title: request.title,
                                                            notes: request.notes || '',
                                                            car: request.car,
                                                            address: request.address,
                                                            budget: request.budget,
                                                            distance: request.distance || '',
                                                            userId: request.userId || '',
                                                            zip: request.zip || '',
                                                            locationLat: request.locationLat ?? '',
                                                            locationLng: request.locationLng ?? '',
                                                            date: request.date || request.updatedAt || '',
                                                        }
                                                    }))}
                                                    activeOpacity={0.8}
                                                >
                                                    <LinearGradient
                                                        colors={['#2B66F8', '#081E72']}
                                                        start={{ x: 0, y: 1 }}
                                                        end={{ x: 1, y: 0 }}
                                                        style={{
                                                            borderRadius: 14,
                                                            minHeight: 56,
                                                            paddingHorizontal: 16,
                                                            alignItems: 'center',
                                                            justifyContent: 'center',
                                                        }}
                                                    >
                                                        <Text className="text-white font-outfit-bold" style={TYPE.button}>
                                                            {t('dashboard.mechanic.viewRequest')}
                                                        </Text>
                                                    </LinearGradient>
                                                </TouchableOpacity>
                                                <TouchableOpacity
                                                    className="items-center justify-center"
                                                    style={{ minHeight: 56, borderRadius: 14, backgroundColor: '#E6EAF2' }}
                                                    activeOpacity={0.8}
                                                    onPress={guard(() => handleDecline(request.id))}
                                                >
                                                    <Text className="font-outfit-bold" style={{ ...TYPE.button, color: '#4A5470' }}>
                                                        {t('dashboard.mechanic.decline')}
                                                    </Text>
                                                </TouchableOpacity>
                                            </View>
                                            )}
                                        </View>
                                    </View>
                                );
                            });
                            if (!multiRequests) return <View className="gap-4">{cards}</View>;
                            return (
                                <View>
                                    <ScrollView
                                        horizontal
                                        showsHorizontalScrollIndicator={false}
                                        decelerationRate="fast"
                                        snapToInterval={requestCardWidth + REQUEST_CARD_GAP}
                                        snapToAlignment="start"
                                        style={{ marginHorizontal: -24 }}
                                        contentContainerStyle={{ paddingHorizontal: 20, gap: REQUEST_CARD_GAP, alignItems: 'flex-start' }}
                                        onMomentumScrollEnd={(e) => {
                                            const idx = Math.round(e.nativeEvent.contentOffset.x / (requestCardWidth + REQUEST_CARD_GAP));
                                            setRequestPage(Math.max(0, Math.min(visibleRequests.length - 1, idx)));
                                        }}
                                    >
                                        {cards}
                                    </ScrollView>
                                    {/* Same-size dots centered under the cards, like any pager: nothing floats above the first card. */}
                                    <View
                                        className="flex-row items-center justify-center"
                                        style={{ gap: 8, marginTop: 2 }}
                                        accessibilityLabel={`${requestPageIdx + 1} / ${visibleRequests.length}`}
                                        testID="request-pager-dots"
                                    >
                                        {visibleRequests.map((r, i) => (
                                            <View key={r.id} style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: i === requestPageIdx ? '#1E56E3' : '#CBD8F5' }} />
                                        ))}
                                    </View>
                                </View>
                            );
                        })()}
                            </>) : null}
                        </View>
                    )}

                    {/* Needs your attention */}
                    {(shownAttention.length > 0 || hiddenAttention.length > 0) && (
                        <View className="mt-4 mb-2">
                            <SectionTitle
                                title={t('dashboard.mechanic.attention.title')}
                                collapsed={attention.collapsed}
                                onToggle={attention.toggleCollapsed}
                                actionLabel={hiddenAttention.length > 0 ? t('dashboard.attention.showHidden', { count: hiddenAttention.length }) : undefined}
                                onAction={attention.restoreAll}
                            />
                            {!attention.collapsed && (
                                <>
                                    <AttentionList
                                        items={shownAttention}
                                        hideLabel={t('dashboard.mechanic.attention.hide')}
                                        onDismiss={(item) => hideAlert(attentionKey(item))}
                                    />
                                </>
                            )}
                        </View>
                    )}

                    {/* Nothing earned yet today: the status line (go online / on the lookout) and, for a technician with no jobs yet, tips for
                        the first one: above "Today", where it is seen first. */}
                    {earnedToday !== null && earnedToday <= 0 ? (
                        <View className="mt-6">
                            <EarnNudgeStrip
                                nudge={{
                                    ...(mechanicStatus !== 'available'
                                        ? { label: t('dashboard.mechanic.nudge.offlineLabel'), text: t('dashboard.mechanic.nudge.goAvailable'), cta: t('dashboard.mechanic.nudge.goAvailableCta'), onPress: () => { setMechanicStatus('available').catch(() => undefined); } }
                                        : { live: true, label: t('dashboard.mechanic.nudge.liveLabel'), text: openRequests.length > 0 ? t('dashboard.mechanic.nudge.requests', { count: openRequests.length }) : t('dashboard.mechanic.nudge.lookoutText') }),
                                    // Only what THIS technician still lacks (see useMechanicTips); each one leads to where it is done.
                                    tips: mechanicTips.tips.map((tip) => ({
                                        key: tip.key,
                                        icon: tip.icon,
                                        ...tipTexts('dashboard.mechanic.nudge.tips', tip),
                                        onPress: tip.route ? () => { mechanicTips.track(tip.key); router.push(tip.route as never); } : undefined,
                                        onDismiss: () => mechanicTips.dismiss(tip.key),
                                    })),
                                }}
                            />
                        </View>
                    ) : null}

                    {jobsOn && jobAlerts.on === true ? (
                        <View className="mt-6">
                            <JobOpeningsCard
                                items={jobBoard.items}
                                onOpen={(job) => router.push({ pathname: '/job-detail' as never, params: { id: job.id } })}
                                onSeeAll={() => router.push('/jobs' as never)}
                            />
                        </View>
                    ) : null}

                    {/* Today */}
                    <View className="mt-8">
                        <SectionTitle title={t('dashboard.mechanic.todayTitle')} actionLabel={t('dashboard.mechanic.viewEarnings')} onAction={() => router.push('/payments')} />
                        <TodayBlock
                            earnedLabel={t('dashboard.mechanic.earnedToday')}
                            earned={earnedToday === null ? null : formatMoney(earnedToday)}
                            footer={earningsSummary ? (
                                <Text className="font-outfit-regular" style={{ fontSize: 13, color: 'rgba(255,255,255,0.85)' }}>
                                    {t('dashboard.mechanic.readyToPay')} · <Text className="font-outfit-bold" style={{ color: '#FFFFFF' }}>{formatMoney(Number(earningsSummary.readyNet) || 0)}</Text>
                                </Text>
                            ) : undefined}
                            jobsLabel={t('dashboard.mechanic.jobsToday')}
                            jobs={jobsToday.toString()}
                            ratingLabel={t('dashboard.mechanic.rating')}
                            rating={
                                !mechanicStats
                                    ? '—'
                                    : Number.isFinite(Number(mechanicStats.avgRating)) && mechanicStats.avgRating != null
                                      ? Number(mechanicStats.avgRating).toFixed(1)
                                      : t('dashboard.mechanic.noRating')
                            }
                            ratingSub={mechanicStats && mechanicStats.ratingCount > 0 ? `${mechanicStats.ratingCount}` : undefined}
                            onRatingPress={mechanicStats && mechanicStats.ratingCount > 0 ? () => setReviewsOpen(true) : undefined}
                        />
                    </View>

                    {/* Weekly earnings */}
                    {week && week.total > 0 && (
                        <View className="mt-8">
                            <SectionTitle title={t('dashboard.mechanic.weekTitle')} actionLabel={t('dashboard.mechanic.payouts')} onAction={() => router.push('/payments')} />
                            <WeeklyEarnings
                                label={t('dashboard.mechanic.thisWeek')}
                                total={formatMoney(week.total)}
                                days={week.days}
                                todayIdx={week.todayIdx}
                                dayLabels={t('dashboard.mechanic.dayLetters', { returnObjects: true }) as unknown as string[]}
                                footerLabel={earningsSummary ? t('dashboard.mechanic.paidOut') : undefined}
                                footerValue={earningsSummary ? formatMoney(Number(earningsSummary.paidOut) || 0) : undefined}
                            />
                        </View>
                    )}

                    {/* The last finished jobs, in the same three lines as the owner's: kind, job and vehicle, and how the customer was rated. */}
                    {recentJobs.length > 0 && (
                        <View className="mt-8">
                            <SectionTitle title={t('dashboard.mechanic.recent.title')} actionLabel={t('dashboard.mechanic.recent.seeAll')} onAction={() => router.push({ pathname: '/(tabs)/appointments', params: { tab: 'past' } } as never)} collapsed={recentJobsCollapsed} onToggle={() => setRecentJobsCollapsed((v) => !v)} />
                            {!recentJobsCollapsed ? <RecentActivityList
                                items={recentJobs.map((a) => ({
                                    id: a.id,
                                    title: a.title || t(`requestAssistance.header.${a.type === 'videocall' ? 'videoCall' : a.type === 'scheduled' ? 'scheduled' : 'immediate'}`),
                                    sub: a.car || '',
                                    date: formatLocalDateTime(a.completedAt || a.date, i18n.language) || undefined,
                                    kicker: t(`dashboard.user.recent.kind.${a.type === 'videocall' ? 'video' : a.type === 'scheduled' ? 'scheduled' : 'immediate'}`),
                                    icon: a.type === 'videocall' ? Video : a.type === 'scheduled' ? ClipboardList : Clock,
                                    meta: a.clientRating != null
                                        ? { text: t('dashboard.mechanic.recent.rated'), tone: 'done', stars: a.clientRating }
                                        : { text: t('dashboard.mechanic.recent.notRated'), tone: 'todo' },
                                    amount: a.budget ? String(a.budget) : undefined,
                                    onPress: guard(() => router.push({ pathname: '/(tabs)/appointments/[id]', params: { id: a.id } })),
                                }))}
                            /> : null}
                        </View>
                    )}

                    {/* ASE certification */}
                    <View className="mt-8 mb-4">
                        <AseCta
                            badge={t('dashboard.mechanic.promoBadge')}
                            title={t('dashboard.mechanic.promoTitle')}
                            subtitle={t('dashboard.mechanic.promoDescription')}
                            onPress={() => router.push('/(tabs)/ase')}
                        />
                    </View>
                    </View>
                </KeyboardAwareScrollView>

                <UndoToast
                    id={hideUndo?.id ?? null}
                    label={t('dashboard.mechanic.requestHiddenToast')}
                    actionLabel={t('dashboard.attention.undo')}
                    onAction={() => { if (hideUndo) dismissed.restore(hideUndo.reqId); setHideUndo(null); }}
                    onDone={() => setHideUndo(null)}
                    bottom={96}
                />

                <UndoToast
                    id={undo?.id ?? null}
                    label={t('dashboard.attention.hiddenToast')}
                    actionLabel={t('dashboard.attention.undo')}
                    onAction={() => { if (undo) attention.restore(undo.key); setUndo(null); }}
                    onDone={() => setUndo(null)}
                />

                {/* The ratings still owed open from below */}
                {offerDialog}
                <ObdReportSheet appointments={obdSheetFor} onClose={() => { setObdSheetFor(null); setObdReload((n) => n + 1); }} onChanged={() => setObdReload((n) => n + 1)} />
                <ReviewsSheet
                    visible={reviewsOpen}
                    onClose={() => setReviewsOpen(false)}
                    isTechnician
                    average={profileReviews.average ?? (mechanicStats?.avgRating != null && Number.isFinite(Number(mechanicStats.avgRating)) ? Number(mechanicStats.avgRating) : null)}
                    count={profileReviews.count ?? mechanicStats?.ratingCount ?? 0}
                    items={profileReviews.items}
                    loading={profileReviews.loading}
                    failed={profileReviews.failed}
                    failedStatus={profileReviews.failedStatus}
                    partial={profileReviews.partial}
                    hasMore={profileReviews.hasMore}
                    onLoadMore={profileReviews.loadMore}
                />
                <OwnerSheet visible={ratingOpen && toRate.length > 0} title={t('dashboard.rating.heading.mechanic')} onClose={() => setRatingOpen(false)} scrollBody>
                    <PendingRatings appointments={toRate} role="mechanic" onSent={() => void refreshAppointments()} onClose={() => setRatingOpen(false)} />
                </OwnerSheet>

                {/* Status sheet */}
                <MechanicStatusSheet
                    visible={showStatusModal}
                    title={t('dashboard.mechanic.changeStatus')}
                    current={mechanicStatus === 'busy' || mechanicStatus === 'offline' ? mechanicStatus : 'available'}
                    options={statusOptions}
                    onPick={(id) => { setMechanicStatus(id).catch(() => undefined); }}
                    onClose={() => setShowStatusModal(false)}
                />
            </View>
        );
    }

    const activeRequests = getActiveRequests();
    const requestGroups = groupRequests(activeRequests);
    // A filter whose group emptied (the request was accepted, cancelled…) falls back to everything.
    const shownFilter: RequestGroup | 'all' = requestFilter === 'all' || requestGroups.some((g) => g.group === requestFilter) ? requestFilter : 'all';

    if (isLoadingAppointments && !loadedAppointmentsOnce.current && activeRequests.length === 0) {
        return (
            <View className="flex-1 bg-white" style={{ padding: 20 }}>
                <SkeletonCards count={3} />
            </View>
        );
    }

    // Catalog translation first; otherwise the short bundled copy for the types the
    // app has always shipped. A type the app does not know gets its catalog name only.
    const typeLabel = (item: AssistanceTypeCatalogItem) => {
        const hasTranslation = item.translations?.some(tr => tr.languageId === languageId);
        const key = i18nKeyFor(item);
        if (!hasTranslation && key) return t(`dashboard.user.cards.${key}Title`);
        return translatedName(item, languageId);
    };

    // The three ways to ask for help live in the "Request assistance" sheet; every other
    // catalog type (towing, accident, locksmith…) is found in the Requests tab.
    const MAIN_CODES = ['immediate', 'scheduled', 'videocall'];
    const mainTypes = assistanceTypes.filter((i) => MAIN_CODES.includes(codeFor(i) ?? ''));
    // Secondary services (towing, locksmith) sit under the three main ways, quieter. Accident has no flow of its own yet, so it is not offered here.
    const additionalTypes = assistanceTypes.filter((i) => i.type === 'additional' && [...(TIRE_CENTER_ENABLED ? ['tires'] : []), 'towing', 'locksmith'].includes(codeFor(i) ?? ''));
    const SHEET_SUBTITLE: Record<string, string> = {
        immediate: t('dashboard.user.sheet.immediate'),
        scheduled: t('dashboard.user.sheet.scheduled'),
        videocall: t('dashboard.user.sheet.videoCall'),
    };

    // No identity gate: verification is optional for users. A type with no resolvable
    // code has no route, so its shortcut renders disabled.
    const startType = (item: AssistanceTypeCatalogItem) => {
        const route = assistanceTypeRoute(item);
        if (!route) return undefined;
        return () => {
            setSheet(null);
            router.push(route);
        };
    };

    const openRequest = (req: Appointment) => {
        // pending/offered have no appointment row yet — the searching screen is the
        // canonical "waiting for a mechanic" view and handles the offer hand-off.
        if (req.status === 'pending' || req.status === 'offered') {
            if (req.type === 'scheduled') {
                router.push({ pathname: '/(tabs)/request-assistance/scheduled-offers', params: { requestId: req.id } });
                return;
            }
            if (isTowingRequest(req)) {
                router.push({ pathname: '/(tabs)/request-assistance/towing-offers', params: { requestId: req.id } });
                return;
            }
            if (isLocksmithRequest(req)) {
                router.push({ pathname: '/(tabs)/request-assistance/locksmith-offers' as never, params: { requestId: req.id } });
                return;
            }
            router.push({
                pathname: '/(tabs)/request-assistance/searching',
                params: { requestId: req.id, type: req.type }
            });
            return;
        }
        router.push(`/(tabs)/appointments/${req.id}` as any, { withAnchor: true });
    };

    const doCancelRequest = async (id: string) => {
        try {
            await assistanceDAO.updateStatus(id, '', 'cancelled');
        } catch (error) {
            // A failure used to be swallowed here: the card just stayed put and the
            // user had no way to tell why. The backend's reason goes under the message.
            console.error('Failed to cancel assistance request', error);
            const reason = error instanceof ApiError ? error.message : '';
            const message = [t('dashboard.user.cancelFailedMessage'), reason].filter(Boolean).join('\n\n');
            if (Platform.OS === 'web') window.alert(`${t('dashboard.user.cancelFailedTitle')}\n\n${message}`);
            else appAlert(t('dashboard.user.cancelFailedTitle'), message);
        } finally {
            // Also on failure: a request already gone (404) or canceled before a
            // later step failed must not linger on the dashboard.
            await refreshAppointments();
        }
    };

    const cancelRequest = (id: string) => {
        if (Platform.OS === 'web') {
            if (window.confirm(t('dashboard.user.cancelConfirmTitle'))) void doCancelRequest(id);
            return;
        }
        appAlert(t('dashboard.user.cancelConfirmTitle'), t('dashboard.user.cancelConfirmMessage'), [
            { text: t('dashboard.user.cancelConfirmNo'), style: 'cancel' },
            { text: t('dashboard.user.cancelConfirmYes'), style: 'destructive', onPress: () => void doCancelRequest(id) },
        ]);
    };

    // The unfinished scheduled request is not hidden for a while like the other alerts: it comes back every time. Its X deletes the draft, after asking.
    const discardDraft = () => {
        const run = async () => { if (user?.id) await clearDraft(`user:${user.id}`); await scheduledAttention.reload(); };
        if (Platform.OS === 'web') {
            if (window.confirm(t('dashboard.user.attention.draft.discardTitle'))) void run();
            return;
        }
        appAlert(t('dashboard.user.attention.draft.discardTitle'), t('dashboard.user.attention.draft.discardMessage'), [
            { text: t('dashboard.user.attention.draft.discardNo'), style: 'cancel' },
            { text: t('dashboard.user.attention.draft.discardYes'), style: 'destructive', onPress: () => void run() },
        ]);
    };

    // ── Needs your attention: only what the data says needs the owner ──
    const offered = activeRequests.filter((r) => r.status === 'offered');
    const toConfirm = activeRequests.filter((r) => r.status === 'awaiting_confirmation');
    const attentionItems: OwnerAttentionItem[] = [];
    // Confirm the finished service right from the alert (it is charged then); "not done" goes through the detail.
    const doConfirm = async (a: Appointment) => {
        setConfirmingId(a.id);
        try {
            if (a.type === 'videocall') await videoCallDAO.confirm(a.id);
            else await onSiteDAO.confirm(a.id);
            setRateAfterConfirm(true);
        } catch (error) {
            // 409: it was already confirmed (or confirmed itself): the refresh below shows it as it is.
            if (!(error instanceof ApiError && error.statusCode === 409)) appAlert(t('appointments.onSiteConfirm.owner.confirmFailed'));
        } finally {
            setConfirmingId(null);
            await refreshAppointments();
        }
    };
    const askConfirm = (a: Appointment) =>
        appAlert(t('dashboard.user.attention.confirm.alertTitle'), t('dashboard.user.attention.confirm.alertBody'), [
            { text: t('dashboard.user.attention.confirm.alertNo'), style: 'cancel' },
            { text: t('dashboard.user.attention.confirm.alertYes'), onPress: () => void doConfirm(a) },
        ]);
    // The soonest moment each kind of alert runs out: an offer's hold, a service's automatic confirmation.
    const soonest = (list: (string | null | undefined)[]) => list.filter((d): d is string => !!d && Number.isFinite(Date.parse(d))).sort((a, b) => Date.parse(a) - Date.parse(b))[0];
    const offerDeadline = soonest(offered.map((r) => r.offerExpiresAt));
    const confirmDeadline = soonest(toConfirm.map((r) => confirmDeadlines[r.id]));
    // The one to confirm first is the one that confirms itself first.
    const confirmFirst = [...toConfirm].sort((a, b) => Date.parse(confirmDeadlines[a.id] ?? '9999') - Date.parse(confirmDeadlines[b.id] ?? '9999'))[0];
    if (offered.length > 0) {
        attentionItems.push({
            id: 'offers', signature: `offers:${offered.map((r) => r.id).join(',')}`, tone: 'blue', icon: Zap,
            title: t('dashboard.user.attention.offers.title', { count: offered.length }),
            sub: t('dashboard.user.attention.offers.sub'),
            cta: t('dashboard.user.attention.offers.cta'),
            timer: offerDeadline ? { deadline: offerDeadline, urgentUnderMinutes: 3, label: (time) => t('dashboard.attention.timer.offer', { time }) } : undefined,
            onPress: guard(() => openRequest(offered[0])),
        });
    }
    if (scheduledAttention.withOffers.length > 0) {
        const total = scheduledAttention.withOffers.reduce((n, o) => n + o.count, 0);
        const first = scheduledAttention.withOffers[0];
        attentionItems.push({
            id: 'scheduled-offers', signature: `scheduled-offers:${scheduledAttention.withOffers.map((o) => `${o.id}=${o.count}`).join(',')}`, tone: 'blue', icon: Zap,
            title: t('dashboard.user.attention.offers.title', { count: total }),
            sub: t('dashboard.user.attention.offers.sub'),
            cta: t('dashboard.user.attention.offers.cta'),
            onPress: guard(() => router.push({ pathname: '/(tabs)/request-assistance/scheduled-offers', params: { requestId: first.id } })),
        });
    }
    if (scheduledAttention.quotes.length > 0) {
        const first = scheduledAttention.quotes[0];
        attentionItems.push({
            id: 'scheduled-quote', signature: `scheduled-quote:${scheduledAttention.quotes.join(',')}`, tone: 'amber', icon: FileText,
            title: t('dashboard.user.attention.finalQuote.title'),
            sub: t('dashboard.user.attention.finalQuote.sub'),
            cta: t('dashboard.user.attention.finalQuote.cta'),
            onPress: guard(() => router.push({ pathname: '/(tabs)/request-assistance/scheduled-final-quote', params: { requestId: first } })),
        });
    }
    if (scheduledAttention.draft) {
        attentionItems.push({
            id: 'scheduled-draft', signature: 'scheduled-draft', tone: 'blue', icon: RotateCcw,
            title: t('dashboard.user.attention.draft.title'),
            sub: t('dashboard.user.attention.draft.sub'),
            cta: t('dashboard.user.attention.draft.cta'),
            onPress: guard(() => router.push({ pathname: '/(tabs)/request-assistance/scheduled', params: { type: 'scheduled', entry: String(Date.now()) } })),
        });
    }
    if (toConfirm.length > 0) {
        attentionItems.push({
            id: 'confirm', signature: `confirm:${toConfirm.map((r) => r.id).join(',')}`, tone: 'amber', icon: AlertTriangle,
            title: t('dashboard.user.attention.confirm.title'),
            // Which service it is, in a line: its title and when it was, plus how many more wait (the full explanation is in the confirm dialog).
            sub: [
                splitJobTitle(confirmFirst.title).main || t('dashboard.user.attention.confirm.sub'),
                formatLocalDateTime(confirmFirst.date, i18n.language),
                toConfirm.length > 1 ? t('dashboard.user.attention.confirm.more', { count: toConfirm.length - 1 }) : null,
            ].filter(Boolean).join(' · '),
            cta: t('dashboard.user.attention.confirm.cta'),
            timer: confirmDeadline ? { deadline: confirmDeadline, urgentUnderMinutes: 120, label: (time) => t('dashboard.attention.timer.confirm', { time }) } : undefined,
            // The simple case is done right here; the work not being done goes through the detail ("Review").
            quick: { label: t('dashboard.user.attention.confirm.quick'), busy: confirmingId !== null, onPress: guard(() => askConfirm(confirmFirst)) },
            onPress: guard(() => openRequest(confirmFirst)),
        });
    }

    // The rating of the technician is still owed: it stays here until it is given (recent finished jobs only).
    const toRate = pendingRatings(appointments, 'user');
    if (toRate.length > 0) {
        attentionItems.push({
            id: 'rate', signature: `rate:${toRate.map((a) => a.id).join(',')}`, tone: 'blue', icon: Star,
            title: t('dashboard.user.attention.rate.title'),
            count: toRate.length,
            // One page per finished job: the technician's name in bold (surname as its initial) and the kind of assistance with its day under it.
            slides: toRate.map((a) => {
                const kind = String(a.assistanceType ?? a.type ?? '').toLowerCase();
                const kindLabel = ['immediate', 'scheduled', 'videocall', 'accident'].includes(kind) ? t(`appointments.detail.types.${kind}`) : '';
                const done = new Date(a.completedAt ?? a.updatedAt ?? '');
                const day = isNaN(done.getTime()) ? '' : done.toLocaleDateString(i18n.language, { month: 'short', day: 'numeric' });
                const kindWithDay = kindLabel && day ? `${kindLabel} (${day})` : kindLabel;
                const name = a.mechanicId ? customerNames[a.mechanicId] : '';
                return { id: a.id, title: name || kindWithDay || a.title || "", sub: name ? kindWithDay || a.car || undefined : t('dashboard.user.attention.rate.sub') };
            }),
            cta: t('dashboard.user.attention.rate.cta'),
            // They open right here: a card per service, side by side.
            onPress: () => setRatingOpen(true),
        });
    }

    const shownAttention = visibleAttention(attentionItems, attention.dismissed);
    const hiddenAttention = attentionItems.filter((i) => attention.dismissed.has(attentionKey(i)));

    // Rows that carry no title of their own (older ones) fall back to their service type.
    const serviceName = (a: Appointment) =>
        a.title ||
        t(`requestAssistance.header.${a.type === 'videocall' ? 'videoCall' : a.type === 'scheduled' ? 'scheduled' : 'immediate'}`);

    // ── Upcoming appointment: the nearest confirmed future one ──
    const dateLabel = (raw?: string) => {
        const d = raw ? new Date(raw) : null;
        return d && !isNaN(d.getTime())
            ? d.toLocaleDateString(i18n.language, { weekday: 'short', month: 'short', day: 'numeric' })
            : raw || '';
    };
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const upcoming = appointments
        .filter((a) => (a.status === 'scheduled' || (a.status === 'accepted' && a.type === 'scheduled')) && !isNaN(Date.parse(a.date)) && Date.parse(a.date) >= startOfToday.getTime())
        .sort((a, b) => Date.parse(a.date) - Date.parse(b.date))[0];

    // ── Vehicle care & activity ──
    const vehicle = vehicles.find((v) => v.id === vehicleId) ?? vehicles[0];
    // An old job saved without the year ("Ford Mustang") borrows it from the vehicle it belongs to, so the rows read alike.
    const vehicleShort = (a: Appointment) => {
        const car = a.car || '';
        const year = vehicle?.year ? String(vehicle.year) : '';
        return car && year && !car.includes(year) && vehicle?.model && car.toLowerCase().includes(vehicle.model.toLowerCase()) ? `${year} ${car}` : car;
    };
    const recent = appointments
        .filter((a) => a.status === 'completed')
        .filter((a) => !vehicle || (vehicle.model ? a.car?.toLowerCase().includes(vehicle.model.toLowerCase()) : true))
        .sort((a, b) => (b.completedAt || b.updatedAt || '').localeCompare(a.completedAt || a.updatedAt || ''))
        .slice(0, 3);

    const openMileageSheet = () => {
        setMileageInput(vehicle?.mileage != null ? String(vehicle.mileage) : '');
        setMileageError(null);
        setSheet('mileage');
    };
    const saveMileage = async () => {
        if (!vehicle?.id) return;
        const miles = parseInt(mileageInput, 10);
        if (!Number.isFinite(miles)) return;
        setSavingMileage(true);
        setMileageError(null);
        try {
            await vehicleDAO.update(vehicle.id, { mileage: miles });
            setVehicles((prev) => prev.map((v) => (v.id === vehicle.id ? { ...v, mileage: miles } : v)));
            setSheet(null);
        } catch (error) {
            console.error('Failed to save mileage', error);
            setMileageError(t('dashboard.user.vehicleCare.mileageError'));
        } finally {
            setSavingMileage(false);
        }
    };

    return (
        <View className="flex-1" style={{ backgroundColor: '#F6F8FC' }}>
            <KeyboardAwareScrollView
                
                {...scrollProps}
                showsVerticalScrollIndicator={false}
                contentContainerStyle={{ paddingHorizontal: DASHBOARD_PADDING_X, paddingTop: 18, paddingBottom: 40 + tabInset }}
            >
                {/* Section Badge */}
                <View style={{ marginTop: 14 }}>
                  <View className="flex-row items-center gap-1.5 px-2.5 py-1 rounded-full" style={{ backgroundColor: '#EAF1FF', alignSelf: 'flex-start', marginBottom: 12 }}>
                    <View className="rounded-full" style={{ width: 5, height: 5, backgroundColor: '#1E56E3' }} />
                    <Text className="font-outfit-bold" style={{ fontSize: 12, letterSpacing: 1.3, color: '#1E56E3' }}>
                        {t(getTimeGreetingKey())}
                    </Text>
                </View>
                </View>

                {/* Title */}
                <Text className="font-outfit-bold" style={{ ...TYPE.screenTitle, color: '#0B1530' }}>
                    {t('dashboard.user.title')}{user?.name ? `, ${user.name.split(' ')[0]}` : ''}
                </Text>

                {/* Subtitle */}
                <Text className="font-outfit-regular" style={{ fontSize: 14, lineHeight: 20, marginTop: 8, color: '#6B7490' }}>
                    {t('dashboard.user.subtitle')}
                </Text>

                <AddPhoneBanner className="mt-4" />

                {/* Primary action + emergency shortcuts */}
                <View style={{ marginTop: 18 }}>
                    <RequestAssistanceCta
                        title={t('dashboard.user.requestCta.title')}
                        subtitle={t('dashboard.user.requestCta.subtitle')}
                        onPress={() => setSheet('request')}
                    />
                </View>

                {/* Tips for this owner: only what is still missing to ask for help without a hitch (card, vehicle, address, verification). */}
                {ownerTips.tips.length > 0 ? (
                    <View style={{ marginTop: 18 }}>
                        <EarnNudgeStrip
                            nudge={{
                                tips: ownerTips.tips.map((tip) => ({
                                    key: tip.key,
                                    icon: tip.icon,
                                    ...tipTexts('dashboard.user.tips', tip),
                                    onPress: tip.route ? () => { ownerTips.track(tip.key); router.push(tip.route as never); } : undefined,
                                    onDismiss: () => ownerTips.dismiss(tip.key),
                                })),
                            }}
                        />
                    </View>
                ) : null}

                {/* Active requests: open, cancel — as before */}
                {activeRequests.length > 0 && (
                    <View style={{ marginTop: 24 }}>
                        <OwnerSectionTitle title={t('dashboard.user.activeRequestTitle', { count: activeRequests.length })} />
                        {requestGroups.length > 1 ? (
                            <RequestFilterChips
                                selected={shownFilter}
                                onSelect={setRequestFilter}
                                chips={[
                                    { id: 'all' as const, label: t('dashboard.user.requestGroups.all'), count: activeRequests.length },
                                    ...requestGroups.map((g) => ({ id: g.group, label: t(`dashboard.user.requestGroups.${g.group}`), count: g.items.length })),
                                ]}
                            />
                        ) : null}
                        <HorizontalCards>
                            {requestGroups
                                .filter((g) => shownFilter === 'all' || g.group === shownFilter)
                                .flatMap((g) => g.items)
                                .map((item) => (
                                    <UserRequestCard
                                        key={item.id}
                                        id={item.id}
                                        refCode={item.refCode}
                                        type={item.type}
                                        assistanceType={item.assistanceType}
                                        title={item.title}
                                        car={item.car}
                                        address={item.address}
                                        notes={item.notes}
                                        status={item.status}
                                        offerExpiresAt={item.offerExpiresAt}
                                        offersCloseAt={item.offersCloseAt}
                                        date={item.date}
                                        startNow={item.startNow}
                                        startedAt={item.startedAt}
                                        onPress={guard(() => openRequest(item))}
                                        onCancel={guard(() => cancelRequest(item.id))}
                                    />
                                ))}
                        </HorizontalCards>
                    </View>
                )}

                {/* Needs your attention: only while there is something to act on (and not hidden) */}
                {(shownAttention.length > 0 || hiddenAttention.length > 0) && (
                    <View style={{ marginTop: 24 }}>
                        <OwnerSectionTitle
                            title={t('dashboard.user.attention.title')}
                            collapsed={attention.collapsed}
                            onToggle={attention.toggleCollapsed}
                            actionLabel={hiddenAttention.length > 0 ? t('dashboard.attention.showHidden', { count: hiddenAttention.length }) : undefined}
                            onAction={attention.restoreAll}
                        />
                        {!attention.collapsed && (
                            <>
                                <OwnerAttentionList
                                    items={shownAttention}
                                    hideLabel={t('dashboard.user.attention.hide')}
                                    onDismiss={(item) => (item.id === 'scheduled-draft' ? discardDraft() : hideAlert(attentionKey(item)))}
                                />
                            </>
                        )}
                    </View>
                )}

                {/* Upcoming appointment */}
                {upcoming && (
                    <View style={{ marginTop: 24 }}>
                        <OwnerSectionTitle title={t('dashboard.user.upcoming.title')} />
                        <UpcomingCard
                            title={serviceName(upcoming)}
                            sub={[dateLabel(upcoming.date), upcoming.time].filter(Boolean).join(' · ')}
                            statusLabel={t('dashboard.user.upcoming.confirmed')}
                            onPress={guard(() => openRequest(upcoming))}
                        />
                    </View>
                )}

                {/* Vehicle care & activity */}
                {vehicle && (
                    <View style={{ marginTop: 24 }}>
                        <OwnerSectionTitle title={t('dashboard.user.vehicleCare.title')} collapsed={careCollapsed} onToggle={() => setCareCollapsed((v) => !v)} />
                        {!careCollapsed && <VehicleCareCard
                            name={<VehicleTitle vehicle={vehicle} />}
                            ids={<VehicleIdsRow plate={vehicle.plate} vin={vehicle.vin} plateLabel={t('requestAssistance.selectVehicle.plate')} />}
                            canSwitch={vehicles.length > 1}
                            onSwitch={() => setSheet('vehicle')}
                            mileageText={vehicle.mileage != null
                                ? t('dashboard.user.vehicleCare.mileage', { miles: vehicle.mileage.toLocaleString('en-US') })
                                : t('dashboard.user.vehicleCare.noMileage')}
                            mileageCta={vehicle.mileage != null ? t('dashboard.user.vehicleCare.update') : t('dashboard.user.vehicleCare.add')}
                            onMileage={openMileageSheet}
                            vaultLabel={t('vault.link')}
                            vaultSub={t('vault.linkSub')}
                            onVault={() => router.push({ pathname: '/(tabs)/vehicle-vault', params: { vehicleId: vehicle.id ?? '' } } as never)}
                        />}
                        {recent.length > 0 && (
                            <View style={{ marginTop: 20 }}>
                                <OwnerSectionTitle title={t('dashboard.user.recent.title')} actionLabel={t('dashboard.user.recent.seeAll')} onAction={() => router.push({ pathname: '/(tabs)/appointments', params: { tab: 'past' } } as never)} collapsed={recentCollapsed} onToggle={() => setRecentCollapsed((v) => !v)} />
                                {!recentCollapsed ? <RecentActivityList
                                    items={recent.map((a) => ({
                                        id: a.id,
                                        title: serviceName(a),
                                        sub: vehicleShort(a) || '',
                                        date: dateLabel(a.completedAt || a.date) || undefined,
                                        kicker: t(`dashboard.user.recent.kind.${a.assistanceType === 'tires' ? 'tires' : a.type === 'videocall' ? 'video' : a.type === 'scheduled' ? 'scheduled' : 'immediate'}`),
                                        icon: a.type === 'videocall' ? Video : a.type === 'scheduled' ? ClipboardList : Clock,
                                        meta: a.reviewRating != null
                                            ? { text: t('dashboard.user.recent.rated'), tone: 'done', stars: a.reviewRating }
                                            : a.mechanicId ? { text: t('dashboard.user.recent.notRated'), tone: 'todo' } : undefined,
                                        amount: a.budget ? String(a.budget) : undefined,
                                        onPress: guard(() => openRequest(a)),
                                    }))}
                                /> : null}
                            </View>
                        )}
                        {/* The partners' promotions, last: the same blue card the technician's dashboard ends with. */}
                        <View style={{ marginTop: 24, marginBottom: 8 }}>
                            <AseCta
                                icon={BadgePercent}
                                liveDot={false}
                                badge={t('dashboard.user.promo.badge')}
                                title={t('dashboard.user.promo.title')}
                                subtitle={t('dashboard.user.promo.subtitle')}
                                onPress={() => router.push('/(tabs)/promotions' as never)}
                            />
                        </View>
                    </View>
                )}
            </KeyboardAwareScrollView>

            <UndoToast
                id={undo?.id ?? null}
                label={t('dashboard.attention.hiddenToast')}
                actionLabel={t('dashboard.attention.undo')}
                onAction={() => { if (undo) attention.restore(undo.key); setUndo(null); }}
                onDone={() => setUndo(null)}
            />

            {/* Request assistance: the three ways to ask for help */}
            <OwnerSheet visible={ratingOpen && toRate.length > 0} title={t('dashboard.rating.heading.user')} onClose={() => setRatingOpen(false)} scrollBody>
                <PendingRatings appointments={toRate} role="user" onSent={() => void refreshAppointments()} onClose={() => setRatingOpen(false)} />
            </OwnerSheet>
            <OwnerSheet visible={sheet === 'request'} title={t('dashboard.user.sheet.title')} subtitle={t('dashboard.user.sheet.subtitle')} onClose={() => setSheet(null)}>
                <View style={{ gap: 10 }}>
                    {mainTypes.map((item) => (
                        <SheetOption
                            key={item.id}
                            icon={iconFor(item)}
                            title={typeLabel(item)}
                            subtitle={SHEET_SUBTITLE[codeFor(item) ?? '']}
                            gradient
                            onPress={startType(item) ?? (() => undefined)}
                        />
                    ))}
                </View>
                {additionalTypes.length > 0 ? (
                    <View style={{ marginTop: 22, gap: 8 }} testID="sheet-additional-services">
                        <Text className="font-outfit-semibold" style={{ ...TYPE.eyebrow, color: '#6B7490', marginBottom: 2 }}>{t('dashboard.user.sheet.additional').toUpperCase()}</Text>
                        {additionalTypes.map((item) => {
                            const code = codeFor(item) ?? '';
                            return (
                                <AdditionalServiceRow
                                    key={item.id}
                                    testID={`sheet-additional-${code}`}
                                    icon={code === 'towing' ? TowTruckIcon : iconFor(item)}
                                    title={typeLabel(item)}
                                    subtitle={t(`dashboard.user.sheet.additionalSub.${code}`)}
                                    badge={t('dashboard.user.sheet.newBadge')}
                                    onPress={startType(item) ?? (() => undefined)}
                                />
                            );
                        })}
                    </View>
                ) : null}
            </OwnerSheet>

            {/* Switch vehicle */}
            <OwnerSheet visible={sheet === 'vehicle'} title={t('dashboard.user.vehicleCare.switchTitle')} onClose={() => setSheet(null)}>
                <View style={{ gap: 10 }}>
                    {vehicles.map((v) => (
                        <SheetOption
                            key={v.id}
                            icon={Car}
                            title={<VehicleTitle vehicle={v} />}
                            detail={<VehicleIdsRow plate={v.plate} vin={v.vin} plateLabel={t('requestAssistance.selectVehicle.plate')} />}
                            selected={v.id === vehicle?.id}
                            onPress={() => { setVehicleId(v.id ?? null); setSheet(null); }}
                        />
                    ))}
                </View>
            </OwnerSheet>

            {/* Mileage */}
            <OwnerSheet visible={sheet === 'mileage'} title={t('dashboard.user.vehicleCare.mileageTitle')} onClose={() => setSheet(null)}>
                <MileageField
                    value={mileageInput}
                    onChange={setMileageInput}
                    placeholder={t('dashboard.user.vehicleCare.mileagePlaceholder')}
                    saveLabel={t('dashboard.user.vehicleCare.mileageSave')}
                    saving={savingMileage}
                    error={mileageError}
                    onSave={saveMileage}
                />
            </OwnerSheet>
        </View>
    );
}

/** The account running as a tow provider or as a locksmith has its own dashboard; technician and owner keep theirs. */
export default function DashboardScreen() {
    const { user } = useUser();
    if (isLocksmithProvider(user)) return <LocksmithDashboardView />;
    return isTowProvider(user) ? <TowingDashboardView /> : <StandardDashboardScreen />;
}
