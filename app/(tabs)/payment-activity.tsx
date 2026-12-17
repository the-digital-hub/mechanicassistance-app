import { AMOUNT_STYLE, DATE_COLOR, REF_COLOR, paymentStatusColor } from '@/components/payments/statusTone';
import { useTabBarInset } from '@/components/ui/RoundedTabBar';
import { useFocusEffect } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, RefreshControl, ScrollView, Text, TouchableOpacity, View } from 'react-native';

import { type ActivityFilterState, EarningsFiltersBar, toYmd } from '@/components/earnings/EarningsFiltersBar';
import { earningsDAO } from '@/lib/dao/EarningsDAO';
import { type PaymentHistoryItem, type WalletMovement, walletDAO } from '@/lib/dao/WalletDAO';
import { NO_SERVICE_INFO, type WalletServiceInfo, walletServiceInfo } from '@/lib/payments/movementServices';
import { paymentHeadline } from '@/lib/payments/paymentHeadline';
import { formatMoney } from '@/lib/payments/paymentSource';
import { formatLocalDateTime } from '@/lib/video/videoCallTime';

const K = 'wallet';
const PAGE = 20;

/** Movements that put money in; the rest take it out. Same list as WalletSection. */
const CREDITS = ['deposit', 'refund', 'auto_replenish', 'adjustment_credit'];

/**
 * The customer's full payment activity: every service payment (paged) and the
 * wallet's own movements, like the portal's "Recent payment activity".
 */
export default function PaymentActivityScreen() {
    const tabInset = useTabBarInset();
    const { t, i18n } = useTranslation();
    const [payments, setPayments] = useState<PaymentHistoryItem[] | null>(null);
    const [movements, setMovements] = useState<WalletMovement[]>([]);
    const [info, setInfo] = useState<WalletServiceInfo>(NO_SERVICE_INFO);
    const [page, setPage] = useState(1);
    const [total, setTotal] = useState(0);
    const [loadingMore, setLoadingMore] = useState(false);
    const [error, setError] = useState(false);
    const [refreshing, setRefreshing] = useState(false);
    const [filters, setFilters] = useState<ActivityFilterState>({ sort: 'newest' });

    // The statement PDF of the chosen dates (`to` is exclusive on the server, so the last day is sent as the next one).
    const [downloading, setDownloading] = useState(false);
    const [statementError, setStatementError] = useState(false);
    const downloadStatement = async (range: { from?: string; to?: string }) => {
        setDownloading(true);
        setStatementError(false);
        try {
            const next = range.to ? (() => { const d = new Date(`${range.to}T12:00:00`); d.setDate(d.getDate() + 1); return toYmd(d); })() : undefined;
            const uri = await earningsDAO.downloadOwnerStatement({ from: range.from, to: next });
            await Sharing.shareAsync(uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: t('payments.actions.statement') });
        } catch {
            setStatementError(true);
        } finally {
            setDownloading(false);
        }
    };

    /** Date range (both days inclusive) and order, over what is loaded. */
    const shape = useCallback(<T extends { createdAt: string }>(items: T[]): T[] => {
        const out = items.filter((i) => {
            const d = toYmd(new Date(i.createdAt));
            return (!filters.from || d >= filters.from) && (!filters.to || d <= filters.to);
        });
        out.sort((a, b) => (new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()) * (filters.sort === 'oldest' ? 1 : -1));
        return out;
    }, [filters]);
    const shownPayments = useMemo(() => (payments ? shape(payments) : null), [payments, shape]);
    const shownMovements = useMemo(() => shape(movements), [movements, shape]);

    const loadFirst = useCallback(async () => {
        setError(false);
        try {
            const res = await walletDAO.history(1, PAGE);
            setPayments(res.payments.items);
            setTotal(res.payments.total);
            setMovements(res.walletMovements);
            walletServiceInfo(res.payments.items, res.walletMovements).then(setInfo).catch(() => setInfo(NO_SERVICE_INFO));
            setPage(1);
        } catch {
            setError(true);
            setPayments((prev) => prev ?? []);
        }
    }, []);

    useFocusEffect(
        useCallback(() => {
            loadFirst();
        }, [loadFirst]),
    );

    const loadMore = async () => {
        setLoadingMore(true);
        try {
            const res = await walletDAO.history(page + 1, PAGE);
            setPayments((prev) => [...(prev ?? []), ...res.payments.items]);
            walletServiceInfo(res.payments.items, []).then((more) => setInfo((prev) => ({ ...prev, payments: { ...prev.payments, ...more.payments } }))).catch(() => undefined);
            setTotal(res.payments.total);
            setPage(page + 1);
        } catch {
            setError(true);
        } finally {
            setLoadingMore(false);
        }
    };

    const refresh = async () => {
        setRefreshing(true);
        await loadFirst();
        setRefreshing(false);
    };

    const statusLabel = (s: string) => t(`${K}.activity.status.${s}`, { defaultValue: t(`${K}.activity.status.other`) });
    const methodLabel = (m: string) => t(`${K}.activity.method.${m}`, { defaultValue: t(`${K}.activity.method.other`) });

    return (
        <ScrollView
            style={{ backgroundColor: '#F4F6FC' }}
            contentContainerStyle={{ paddingHorizontal: 20, paddingVertical: 24, paddingTop: 32, paddingBottom: 40 + tabInset }}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor="#0047AB" />}
            testID="payment-activity-screen"
        >
            <Text className="text-gray-900 font-outfit-medium text-3xl mb-6">{t(`${K}.activity.title`)}</Text>

            {error && <Text className="font-outfit-semibold text-sm mb-3" style={{ color: '#CF6B6B' }}>{t(`${K}.activity.loadFailed`)}</Text>}

            <EarningsFiltersBar value={filters} onChange={setFilters} statement={{ onDownload: downloadStatement, busy: downloading, failed: statementError, withStatus: false }} />

            <Text className="text-gray-900 font-outfit-semibold text-base mb-2">{t(`${K}.activity.payments`)}</Text>
            {shownPayments === null ? (
                <ActivityIndicator color="#0047AB" />
            ) : shownPayments.length === 0 ? (
                <Text className="text-gray-500 font-outfit-regular text-sm">{t(`${K}.activity.empty`)}</Text>
            ) : (
                <>
                    {shownPayments.map((p) => (
                        <View key={p.id} className="bg-white rounded-xl px-4 py-3 mb-2 border" style={{ borderColor: '#E1EAFB' }}>
                            <View className="flex-row items-center">
                                <View className="flex-1">
                                    <Text className="text-gray-900 font-outfit-semibold text-sm">
                                        <Text style={{ color: paymentStatusColor(p.status) }}>{statusLabel(p.status)}</Text> · {methodLabel(p.method)}
                                    </Text>
                                    <Text className="font-outfit-regular text-[13px]" style={{ color: DATE_COLOR }}>{formatLocalDateTime(p.createdAt, i18n.language)}</Text>
                                    {info.payments[p.id] && <Text className="font-outfit-regular" style={{ fontSize: 13, lineHeight: 16, color: REF_COLOR }} numberOfLines={1} selectable>{info.payments[p.id].ref}</Text>}
                                </View>
                                <Text className="font-outfit-bold" style={{ ...AMOUNT_STYLE, color: '#0B1530' }}>{formatMoney(paymentHeadline(p))}</Text>
                            </View>
                            {Number(p.amountRefunded) > 0 && Number(p.amountCharged) > 0 && (
                                <Text className="text-gray-500 font-outfit-regular text-[13px] mt-1">
                                    {t(`${K}.activity.charged`, { amount: formatMoney(p.amountCharged) })}
                                </Text>
                            )}
                        </View>
                    ))}
                    {(payments?.length ?? 0) < total && (
                        <TouchableOpacity
                            onPress={loadMore}
                            disabled={loadingMore}
                            className="items-center rounded-xl border mt-1"
                            style={{ paddingVertical: 12, borderColor: '#BFD3F5', opacity: loadingMore ? 0.6 : 1 }}
                            accessibilityRole="button"
                        >
                            {loadingMore ? (
                                <ActivityIndicator color="#0047AB" />
                            ) : (
                                <Text className="font-outfit-semibold text-sm" style={{ color: '#0047AB' }}>{t(`${K}.activity.loadMore`)}</Text>
                            )}
                        </TouchableOpacity>
                    )}
                </>
            )}

            <Text className="text-gray-900 font-outfit-semibold text-base mt-6 mb-2">{t(`${K}.activity.movements`)}</Text>
            {shownMovements.length === 0 ? (
                <Text className="text-gray-500 font-outfit-regular text-sm">{t(`${K}.noMovements`)}</Text>
            ) : (
                shownMovements.map((m) => {
                    const credit = CREDITS.includes(m.type);
                    return (
                        <View key={m.id} className="flex-row items-center bg-white rounded-xl px-4 py-3 mb-2">
                            <View className="flex-1">
                                <Text className="text-gray-900 font-outfit-semibold text-sm">
                                    {t(`${K}.movementType.${m.type}`, { defaultValue: t(`${K}.movementType.other`) })}
                                </Text>
                                {info.movements[m.id]?.title ? (
                                    <Text className="text-gray-600 font-outfit-regular text-[13px]" numberOfLines={1}>{info.movements[m.id].title}</Text>
                                ) : null}
                                <Text className="font-outfit-regular text-[13px]" style={{ color: DATE_COLOR }}>{formatLocalDateTime(m.createdAt, i18n.language)}</Text>
                                {info.movements[m.id] && <Text className="font-outfit-regular" style={{ fontSize: 13, lineHeight: 16, color: REF_COLOR }} numberOfLines={1} selectable>{info.movements[m.id].ref}</Text>}
                            </View>
                            <Text className="font-outfit-bold" style={{ ...AMOUNT_STYLE, color: credit ? '#15803D' : '#0B1530' }}>
                                {credit ? '+' : '−'}
                                {formatMoney(Math.abs(Number(m.amount)))}
                            </Text>
                        </View>
                    );
                })
            )}
        </ScrollView>
    );
}
