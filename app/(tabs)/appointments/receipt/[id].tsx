import { SkeletonCards } from '@/components/ui/SkeletonCards';
import { useGlobalSearchParams, useRouter } from 'expo-router';
import { Info } from 'lucide-react-native';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';
import { Body, Card, FlowHeader, OS } from '@/components/on-site/ui';
import { getTypeBar } from '@/components/ui/appointmentCardTheme';
import { Stars } from '@/components/offer/OfferSections';
import { TicketReceipt, type TicketRow, type TicketSection } from '@/components/receipt/TicketReceipt';
import { coarseAddress } from '@/lib/maps/approximateLocation';
import { isRemoteAddress, localizedAddress } from '@/lib/ui/remoteAddress';
import { useIssueLabel } from '@/lib/i18n/requestIssueLabel';
import { useAppointments } from '@/context/AppointmentsContext';
import { useUser } from '@/context/UserContext';
import { isProviderUser } from '@/lib/roles/activeRole';
import { assistanceDAO } from '@/lib/dao/AssistanceDAO';
import { earningsDAO } from '@/lib/dao/EarningsDAO';
import type { MechanicEarning, ProviderBreakdown } from '@/lib/dao/interfaces';
import { walletDAO, type PaymentHistoryItem } from '@/lib/dao/WalletDAO';
import { mechanicReceiptTotals } from '@/lib/receipt/mechanicReceipt';
import { extrasSum, useApprovedExtras } from '@/hooks/useApprovedExtras';
import { isLocksmithRequest } from '@/lib/locksmith/draft';
import { isTowingRequest } from '@/lib/towing/offers';
import { formatLocalDateTime } from '@/lib/video/videoCallTime';

// A mechanic's receipt for one finished job: what the customer paid, what the
// platform kept, and what the mechanic earns. Fees and taxes arrive as a single
// amount on purpose — the server never splits them for a provider.

const money = (v?: string | null) => {
    const n = Number(v);
    return `$${Number.isFinite(n) ? n.toFixed(2) : '0.00'}`;
};

/** What the owner paid for one finished job, from the billing payment of that request. */
function OwnerReceipt({ id }: { id: string }) {
    const router = useRouter();
    const { t, i18n } = useTranslation();
    const k = 'appointments.receipt';
    const { getAppointmentById } = useAppointments();
    const appointment = getAppointmentById(id);
    const [loading, setLoading] = React.useState(true);
    // Every charge of the request: a video call that was extended is billed more than once (the call, then each
    // extension), and the receipt has to add them all up to match the amount the list shows.
    const [charges, setCharges] = React.useState<PaymentHistoryItem[]>([]);
    const payment = charges[0] ?? null;

    React.useEffect(() => {
        let cancelled = false;
        // The job's payment may be past the first page for someone with many services: keep paging until it turns up.
        const same = (a: string | null | undefined) => !!a && a.trim().toLowerCase() === id.trim().toLowerCase();
        const find = async (page: number): Promise<PaymentHistoryItem[]> => {
            const h = await walletDAO.history(page, 100);
            const rows = h.payments.items.filter((p) => same(p.assistanceRequestId));
            if (rows.length > 0 || page * 100 >= h.payments.total || page >= 10) return rows;
            return find(page + 1);
        };
        find(1)
            .then((rows) => {
                if (cancelled) return;
                const charged = rows
                    .filter((p) => Number(p.amountCharged) > 0)
                    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
                setCharges(charged.length > 0 ? charged : rows.slice(0, 1));
            })
            .catch((e) => console.warn('[receipt] payment history failed', e))
            .finally(() => !cancelled && setLoading(false));
        return () => { cancelled = true; };
    }, [id]);

    const back = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)/appointments'));
    const chargedTotal = charges.reduce((sum, p) => sum + Number(p.amountCharged || 0), 0);
    const refundedTotal = charges.reduce((sum, p) => sum + Number(p.amountRefunded || 0), 0);
    const paid = payment ? chargedTotal - refundedTotal : Number(appointment?.budget?.replace('$', '') ?? 0);
    const when = formatLocalDateTime(appointment?.completedAt ?? appointment?.updatedAt, i18n.language);
    const method = payment?.method === 'wallet' ? t(`${k}.owner.methodWallet`) : payment ? t(`${k}.owner.methodCard`) : null;

    const refunded = refundedTotal > 0;
    // What each charge was for, in the words of this job: on a video call the extra charge is the time that was added.
    const isVideoCall = appointment?.type === 'videocall';
    // A locksmith's extras are charged as `parts`: on its receipt that line reads "Extras", and the items are listed under it.
    const isLocksmith = isLocksmithRequest(appointment);
    const providerJob = isLocksmith || isTowingRequest(appointment);
    const extras = useApprovedExtras(id, providerJob);
    const purposeLabel = (purpose: string) => {
        if (purpose === 'parts' && providerJob) return t(`${k}.extras`);
        const key = purpose === 'scope_change' ? 'scopeChange' : purpose === 'service' ? 'service' : null;
        if (key) return t(`${k}.owner.purposes.${key}${isVideoCall ? 'Video' : ''}`, { defaultValue: t(`${k}.owner.purposes.${key}`) });
        return purpose.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());
    };
    const statusKey = payment?.status ?? '';
    const statusOk = ['succeeded', 'charged', 'captured'].includes(statusKey);

    return (
        <View className="flex-1" style={{ backgroundColor: OS.page }}>
            <FlowHeader title={t(`${k}.title`)} onBack={back} />
            {loading ? (
                <View className="flex-1" style={{ padding: 20 }}><SkeletonCards count={3} /></View>
            ) : (
                <Body>
                    {payment ? (
                        <TicketReceipt
                            brandLabel="Mechanic Assistance"
                            title={t(`${k}.title`)}
                            refCode={appointment?.refCode}
                            dateLabel={when}
                            sections={[
                                {
                                    key: 'job',
                                    title: t(`${k}.jobTitle`),
                                    rows: [
                                        ...(appointment?.title ? [{ key: 'svc', label: t(`${k}.owner.service`), value: appointment.title }] : []),
                                        ...(appointment?.car ? [{ key: 'car', label: t(`${k}.owner.vehicle`), value: appointment.car }] : []),
                                        ...(when ? [{ key: 'date', label: t(`${k}.owner.date`), value: when }] : []),
                                    ],
                                },
                                ...(extras.length > 0 ? [{
                                    key: 'extras',
                                    title: t(`${k}.extras`),
                                    rows: extras.map((x, i) => ({ key: `x${i}`, label: x.label, value: money(String(x.price)) })),
                                }] : []),
                                {
                                    key: 'pay',
                                    title: t(`${k}.owner.payment`),
                                    rows: [
                                        ...(method ? [{ key: 'method', label: t(`${k}.owner.paidWith`), value: method }] : []),
                                        // A short, traceable reference of the payment (support can find it by these characters).
                                        ...(charges.length > 0 ? [{ key: 'pid', label: t(`${k}.owner.paymentId`), value: charges.map((c) => `#${c.id.replace(/-/g, '').slice(0, 8).toUpperCase()}`).join(', ') }] : []),
                                        ...(charges.length > 1 ? charges.map((c) => ({ key: c.id, label: purposeLabel(c.purpose), value: money(c.amountCharged) })) : []),
                                        ...(refunded ? [{ key: 'refund', label: t(`${k}.owner.refunded`), value: `-${money(String(refundedTotal))}`, danger: true }] : []),
                                    ],
                                },
                            ]}
                            totalLabel={t(`${k}.owner.paidTitle`)}
                            totalValue={money(String(paid))}
                            statusLabel={t(`${k}.owner.paymentStatus.${statusKey}`, { defaultValue: statusKey })}
                            statusOk={statusOk}
                            footer={t(`${k}.thanks`)}
                        />
                    ) : (
                        <Card>
                            <View className="flex-row items-center p-4" style={{ gap: 12 }}>
                                <View className="items-center justify-center" style={{ width: 36, height: 36, borderRadius: 12, backgroundColor: OS.blueSoft }}>
                                    <Info size={18} color={OS.blue} />
                                </View>
                                <Text className="font-outfit-medium flex-1" style={{ fontSize: 14, lineHeight: 20, color: OS.muted }}>{t(`${k}.owner.notFound`)}</Text>
                            </View>
                        </Card>
                    )}
                </Body>
            )}
        </View>
    );
}

export default function JobReceiptScreen() {
    const { id: rawId } = useGlobalSearchParams();
    const id = Array.isArray(rawId) ? rawId[0] : rawId || '';
    const { user } = useUser();
    return isProviderUser(user) ? <MechanicReceipt id={id} /> : <OwnerReceipt id={id} />;
}

function MechanicReceipt({ id }: { id: string }) {
    const router = useRouter();
    const { t, i18n } = useTranslation();
    const k = 'appointments.receipt';
    const { getAppointmentById } = useAppointments();
    const appointment = getAppointmentById(id);

    const [loading, setLoading] = React.useState(true);
    const [earning, setEarning] = React.useState<MechanicEarning | null>(null);
    const [breakdown, setBreakdown] = React.useState<ProviderBreakdown | null>(null);

    React.useEffect(() => {
        if (!id) return;
        let cancelled = false;
        Promise.all([
            earningsDAO.getForRequest(id).catch(() => null),
            assistanceDAO.getById(id).catch(() => null),
        ])
            .then(([e, req]) => {
                if (cancelled) return;
                setEarning(e);
                setBreakdown(req?.providerBreakdown ?? null);
            })
            .finally(() => !cancelled && setLoading(false));
        return () => { cancelled = true; };
    }, [id]);

    const back = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)/appointments'));

    // What the technician takes home is the number the list card shows (`budget`, extra time included). The service
    // breakdown holds the call alone: its lines are the price before fees and its `total` is already net of them, so
    // the difference is shown as one "fees and taxes" line, and the extra time (already net) comes after the call.
    // The technician sees only what is theirs: the value of the service, the extra time and the sum. Never what was withheld.
    const { total: serviceTotal, extension } = mechanicReceiptTotals(breakdown, appointment?.budget, earning?.netAmount);
    // A locksmith's approved extras come on top of the service value: listed one by one, and added into the total.
    const extras = useApprovedExtras(id, isLocksmithRequest(appointment) || isTowingRequest(appointment));
    const total = serviceTotal + extrasSum(extras);
    const when = formatLocalDateTime(appointment?.completedAt ?? appointment?.updatedAt, i18n.language);
    const statusKey = earning?.status;
    // The job, in the technician's words: its kind, where it was, when it started and ended and how long it took.
    const kind = appointment ? t(getTypeBar(appointment).labelKey) : '';
    const startedAt = formatLocalDateTime(appointment?.startedAt, i18n.language);
    const minutes = appointment?.startedAt && appointment?.completedAt
        ? Math.round((Date.parse(appointment.completedAt) - Date.parse(appointment.startedAt)) / 60000)
        : 0;
    const duration = minutes > 0 ? (minutes >= 60 ? t(`${k}.durationValue`, { h: Math.floor(minutes / 60), m: minutes % 60 }) : t(`${k}.durationShort`, { m: minutes })) : '';
    const issueLabel = useIssueLabel(appointment?.vehicleIssues);
    const isVideo = appointment?.type === 'videocall';
    const conditionLabel = appointment?.vehicleCondition ? t(`requestAssistance.vehicleInformation.condition.${appointment.vehicleCondition}`, { defaultValue: '' }) : '';
    // Where it was: a video call has no place; for the rest the technician sees the area, not the street.
    const place = !appointment?.address ? '' : isRemoteAddress(appointment.address)
        ? String(localizedAddress(appointment.address, t))
        : coarseAddress(appointment.address, appointment.zip) || '';
    const stars = (n?: number | null) => (n && n > 0 ? (
        <View className="flex-row items-center" style={{ gap: 6, marginTop: 3 }}>
            <Stars rating={n} size={14} />
            <Text className="font-outfit-bold" style={{ fontSize: 15, color: OS.text }}>{n}/5</Text>
        </View>
    ) : (
        <Text className="font-outfit-semibold" style={{ fontSize: 15, lineHeight: 22, color: OS.muted, marginTop: 1 }}>{t('appointments.list.card.notRated')}</Text>
    ));
    const jobRows: TicketRow[] = [
        ...((issueLabel || appointment?.title) ? [{ key: 'service', label: t(`${k}.owner.service`), value: issueLabel || appointment?.title || '' }] : []),
        ...(kind ? [{ key: 'kind', label: t(`${k}.kind`), value: kind }] : []),
        ...(appointment?.car ? [{ key: 'car', label: t(`${k}.owner.vehicle`), value: appointment.car }] : []),
        ...(!isVideo && conditionLabel ? [{ key: 'cond', label: t('appointments.list.card.rows.condition'), value: conditionLabel }] : []),
        ...(place ? [{ key: 'where', label: t(`${k}.location`), value: place }] : []),
        ...(startedAt ? [{ key: 'start', label: t(`${k}.started`), value: startedAt }] : []),
        ...(when ? [{ key: 'end', label: t(`${k}.completed`), value: when }] : []),
        ...(duration ? [{ key: 'dur', label: t(`${k}.duration`), value: duration }] : []),
    ];
    const ratingRows: TicketRow[] = [
        { key: 'rateIn', label: t('appointments.list.card.rows.ratingFromCustomer'), node: stars(appointment?.reviewRating) },
        { key: 'rateOut', label: t('appointments.list.card.rows.ratingFromMechanic'), node: stars(appointment?.clientRating) },
    ];
    const earnedOn = formatLocalDateTime(earning?.createdAt, i18n.language);
    const paidOn = statusKey === 'settled' ? formatLocalDateTime(earning?.settledAt, i18n.language) : '';

    const sections: TicketSection[] = [
        { key: 'job', title: t(`${k}.jobTitle`), rows: jobRows },
        { key: 'ratings', title: t(`${k}.ratingsTitle`), rows: ratingRows },
        ...(breakdown
            ? [{
                key: 'earn',
                title: t(`${k}.yourService`),
                rows: [
                    { key: 'val', label: t(`${k}.serviceValue`), value: money(breakdown.total) },
                    ...(extension > 0 ? [{ key: 'ext', label: t(`${k}.extendedTime`), value: money(extension.toFixed(2)) }] : []),
                    ...extras.map((x, i) => ({ key: `x${i}`, label: `${t(`${k}.extras`)} · ${x.label}`, value: money(String(x.price)) })),
                ],
            }]
            : []),
        ...(earning
            ? [{
                key: 'payout',
                title: t(`${k}.payoutTitle`),
                rows: [
                    { key: 'st', label: t(`${k}.status`), value: t(`${k}.statusValue.${earning.status}`) },
                    ...(earnedOn ? [{ key: 'on', label: t(`${k}.earnedOn`), value: earnedOn }] : []),
                    ...(paidOn ? [{ key: 'paid', label: t(`${k}.paidOutOn`), value: paidOn }] : []),
                ],
                note: t(`${k}.mechanicStatusHint.${earning.status}`),
            }]
            : []),
    ];

    return (
        <View className="flex-1" style={{ backgroundColor: OS.page }}>
            <FlowHeader title={t(`${k}.title`)} onBack={back} />
            {loading ? (
                <View className="flex-1" style={{ padding: 20 }}><SkeletonCards count={3} /></View>
            ) : (
                <Body>
                    {breakdown || earning || total > 0 ? (
                        <TicketReceipt
                            brandLabel="Mechanic Assistance"
                            title={t(`${k}.title`)}
                            refCode={appointment?.refCode}
                            dateLabel={when}
                            sections={sections}
                            totalLabel={t(`${k}.totalEarned`)}
                            totalValue={money(String(total))}
                            statusLabel={statusKey ? t(`${k}.statusValue.${statusKey}`) : undefined}
                            statusOk={statusKey === 'settled'}
                            footer={t(`${k}.thanks`)}
                        />
                    ) : (
                        <Card>
                            <View className="flex-row items-center p-4" style={{ gap: 12 }}>
                                <View className="items-center justify-center" style={{ width: 36, height: 36, borderRadius: 12, backgroundColor: OS.blueSoft }}>
                                    <Info size={18} color={OS.blue} />
                                </View>
                                <Text className="font-outfit-medium flex-1" style={{ fontSize: 14, lineHeight: 20, color: OS.muted }}>{t(`${k}.notCharged`)}</Text>
                            </View>
                        </Card>
                    )}
                </Body>
            )}
        </View>
    );
}
