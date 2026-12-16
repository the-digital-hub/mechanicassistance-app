import { useTabBarInset } from '@/components/ui/RoundedTabBar';
import * as Sharing from 'expo-sharing';
import { ChevronLeft, ChevronRight, KeyRound, Layers, type LucideIcon, Wrench } from 'lucide-react-native';
import { useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import * as WebBrowser from 'expo-web-browser';
import { ActivityIndicator, RefreshControl, ScrollView, Text, TouchableOpacity, View } from 'react-native';

import { EarningItemCard } from '@/components/earnings/EarningItemCard';
import { type ActivityFilterState, EarningsFiltersBar, toYmd } from '@/components/earnings/EarningsFiltersBar';
import { EarningsTabs } from '@/components/earnings/EarningsTabs';
import { WalletRoleFilter } from '@/components/earnings/WalletRoleFilter';
import { TowTruckIcon } from '@/components/icons/TowTruck';
import { EarningsSummaryCards } from '@/components/earnings/EarningsSummaryCards';
import { MembershipActivityRow, MembershipEarningsCard } from '@/components/earnings/MembershipEarnings';
import { PayoutAccountCard } from '@/components/earnings/PayoutAccountCard';
import { PayoutHistory } from '@/components/earnings/PayoutHistory';
import { useUser } from '@/context/UserContext';
import { defaultWalletRole, earningKind, filterByWalletRole, hasBothProviderRoles, heldWalletRoles, summarizeEarnings, type WalletRole } from '@/lib/payments/walletRole';
import { connectDAO } from '@/lib/dao/ConnectDAO';
import { earningsDAO } from '@/lib/dao/EarningsDAO';
import { markPaymentsSeen } from '@/lib/payments/newPayments';
import type { EarningsFilters } from '@/lib/dao/interfaces';
import { useConnectStatus, useEarnings, usePayouts } from '@/lib/payments/useEarnings';
import { TYPE } from '@/lib/ui/type';

const K = 'payments';

/** The icon of each role in the wallet's filter: the same ones as the role sheet. */
const ROLE_ICON: Record<WalletRole, LucideIcon> = { towing: TowTruckIcon, locksmith: KeyRound, technician: Wrench, all: Layers };
const PAGE_SIZE = 10;

/** The day after `ymd`: billing's `to` is exclusive, the picker's is inclusive. */
function nextDay(ymd: string): string {
    const [y, m, d] = ymd.split('-').map(Number);
    return toYmd(new Date(y, m - 1, d + 1));
}

/**
 * The mechanic's "Provider payouts": the Stripe account earnings are deposited
 * into, the totals, the earnings activity with date filters, the account
 * statement PDF and the payouts already sent. Payouts are automatic (2 days
 * after the charge, then the next run), so there is nothing to request here.
 */
export default function PaymentsScreen() {
    const tabInset = useTabBarInset();
    const { t } = useTranslation();
    const [filters, setFilters] = useState<ActivityFilterState>({ sort: 'newest' });
      const [downloading, setDownloading] = useState(false);
    const [statementError, setStatementError] = useState(false);
    const [refreshing, setRefreshing] = useState(false);
    const [page, setPage] = useState(0);
    const [tab, setTab] = useState<'activity' | 'payouts' | 'cards'>('activity');
    const { user } = useUser();
    // One wallet for the whole account, with a filter by role when it has two or more: a tow provider opens it on its tows, a locksmith on its jobs, a technician on theirs.
    const bothRoles = hasBothProviderRoles(user);
    const [walletRole, setWalletRole] = useState<WalletRole>(() => defaultWalletRole(user));

    const period = useMemo(
        () => ({ from: filters.from, to: filters.to ? nextDay(filters.to) : undefined }),
        [filters.from, filters.to],
    );
    const query = useMemo<EarningsFilters>(
        () => ({ ...period, sort: filters.sort, ...(filters.pendingOnly ? { status: 'pending' as const } : {}) }),
        [period, filters.sort, filters.pendingOnly],
    );

    const connect = useConnectStatus();
    const earnings = useEarnings(query, { allTime: walletRole !== 'all' });
    // Opening the Wallet: the payments in it are seen, so the badge in the profile menu goes away.
    useFocusEffect(useCallback(() => { if (user?.id) void markPaymentsSeen(user.id); }, [user?.id]));
    const { payouts, reload: reloadPayouts } = usePayouts();

    const refresh = async () => {
        setRefreshing(true);
        await Promise.all([connect.reload(), earnings.reload(), reloadPayouts()]);
        setRefreshing(false);
    };

    const downloadStatement = async (range: { from?: string; to?: string }) => {
        setDownloading(true);
        setStatementError(false);
        try {
            const uri = await earningsDAO.downloadStatement({ from: range.from, to: range.to ? nextDay(range.to) : undefined });
            await Sharing.shareAsync(uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: t(`${K}.actions.statement`) });
        } catch {
            setStatementError(true);
        } finally {
            setDownloading(false);
        }
    };

    const rows = useMemo(() => (earnings.rows ? filterByWalletRole(earnings.rows, walletRole) : null), [earnings.rows, walletRole]);
    // The server's totals are of the whole account; a single role's are summed from its own earnings (null while they load).
    // Earnings whose request could not be read belong to no role: they only show under "All", and the screen says so.
    const unmatched = useMemo(() => (earnings.allRows ?? []).filter((row) => earningKind(row) === null).length, [earnings.allRows]);
    const summary = useMemo(
        () => (walletRole === 'all'
            ? earnings.summary
            : earnings.allRows ? summarizeEarnings(filterByWalletRole(earnings.allRows, walletRole), earnings.summary?.currency) : null),
        [walletRole, earnings.summary, earnings.allRows],
    );
    const pageCount = rows ? Math.max(1, Math.ceil(rows.length / PAGE_SIZE)) : 1;
    const current = Math.min(page, pageCount - 1);
    const pageRows = rows ? rows.slice(current * PAGE_SIZE, (current + 1) * PAGE_SIZE) : [];
    const go = (p: number) => setPage(Math.max(0, Math.min(pageCount - 1, p)));

    return (
        <ScrollView
            style={{ backgroundColor: '#F4F6FC' }}
            contentContainerStyle={{ paddingHorizontal: 20, paddingVertical: 24, paddingBottom: 40 + tabInset }}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor="#0047AB" />}
            testID="earnings-screen"
        >
            <View style={{ marginTop: 8 }}>
<View className="flex-row items-center gap-1.5 mb-4 px-2.5 py-1 rounded-full" style={{ backgroundColor: '#E9F1FF', alignSelf: 'flex-start' }}>
                <View className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: '#0047AB' }} />
                <Text className="text-blue-600 font-outfit-semibold text-xs tracking-widest">{t(`${K}.badge`)}</Text>
            </View>
</View>
            <Text className="text-gray-900 font-outfit-medium text-3xl mb-2">{t(`${K}.title`)}</Text>
            <Text className="text-gray-500 font-outfit-regular text-base mb-6">{t(`${K}.subtitle`)}</Text>

            {/* The Stripe account stays on top only while it blocks the payouts; once it is ready it lives in Payouts. */}
            {connect.status?.canReceiveTransfers ? null : <PayoutAccountCard status={connect.status} error={connect.error} onReturn={connect.reload} />}

            {bothRoles ? (
                <WalletRoleFilter
                    title={t(`${K}.role.filterTitle`)}
                    options={[...heldWalletRoles(user), 'all' as const].map((id) => ({ id, label: t(`${K}.role.${id === 'all' ? 'allRoles' : id}`), description: t(`${K}.role.desc.${id}`), icon: ROLE_ICON[id] }))}
                    value={walletRole}
                    onChange={(role) => { setWalletRole(role); setPage(0); }}
                    testIDPrefix="wallet-role"
                />
            ) : null}

            <EarningsSummaryCards summary={summary} partial={walletRole !== 'all'} />
            {walletRole !== 'all' && unmatched > 0 ? (
                <Text className="text-gray-500 font-outfit-regular mb-4" style={TYPE.helper} testID="wallet-role-unmatched">{t(`${K}.role.unmatched`, { count: unmatched })}</Text>
            ) : null}
            {walletRole !== 'all' && earnings.capped ? (
                <Text className="text-gray-500 font-outfit-regular mb-4" style={TYPE.helper} testID="wallet-role-capped">{t(`${K}.role.capped`)}</Text>
            ) : null}

            <EarningsTabs
                tabs={[{ id: 'activity', label: t(`${K}.tabs.activity`) }, { id: 'payouts', label: t(`${K}.tabs.payouts`) }, { id: 'cards', label: t(`${K}.tabs.cards`) }]}
                value={tab}
                onChange={setTab}
            />

            {tab === 'cards' ? <MembershipEarningsCard /> : null}

            {tab === 'payouts' ? (
                <>
                    {connect.status?.canReceiveTransfers ? <PayoutAccountCard status={connect.status} error={connect.error} onReturn={connect.reload} /> : null}
            <Text className="text-gray-500 font-outfit-regular mb-7 mt-1" style={TYPE.helper}>{t(`${K}.howItWorks`)}</Text>
            <PayoutHistory
                payouts={payouts}
                account={connect.status ? { ready: !!connect.status.canReceiveTransfers, started: !!connect.status.connected } : null}
                onSetup={() => { void connectDAO.onboardingLink().then(({ url }) => WebBrowser.openBrowserAsync(url)).then(() => connect.reload()).catch(() => undefined); }}
            />
                </>
            ) : null}

            {tab === 'activity' ? (
                <>
            <View className="flex-row items-end justify-between mb-3">
                <Text className="text-gray-900 font-outfit-semibold text-lg">{t(`${K}.activity.title`)}</Text>
                {rows && (
                    <View className="px-2.5 py-1 rounded-full" style={{ backgroundColor: '#E9F1FF' }}>
                        <Text className="font-outfit-bold" style={{ ...TYPE.caption, color: '#1E56E3' }}>
                            {t(`${K}.activity.count`, { count: rows.length })}
                        </Text>
                    </View>
                )}
            </View>

            <EarningsFiltersBar value={filters} onChange={(f) => { setFilters(f); setPage(0); }} statement={{ onDownload: downloadStatement, busy: downloading, failed: statementError }} />


            {/* The membership payment, a line going out, above the earnings (it does not follow the filters). */}
            <MembershipActivityRow />

            {rows === null ? (
                <ActivityIndicator color="#0047AB" style={{ marginTop: 12 }} />
            ) : earnings.error ? (
                <Text className="font-outfit-regular text-base text-gray-500">{t(`${K}.activity.loadFailed`)}</Text>
            ) : rows.length === 0 ? (
                <Text className="font-outfit-regular text-base text-gray-500">{t(`${K}.activity.empty`)}</Text>
            ) : (
                <>
                    {pageRows.map((row) => <EarningItemCard key={row.id} row={row} />)}
                    {rows.length > PAGE_SIZE && (
                        <View className="flex-row items-center justify-between mt-1 mb-2" testID="earnings-pager">
                            <TouchableOpacity
                                onPress={() => go(current - 1)}
                                disabled={current === 0}
                                className="w-11 h-11 rounded-full items-center justify-center bg-white border"
                                style={{ borderColor: '#BFD3F5', opacity: current === 0 ? 0.4 : 1 }}
                                accessibilityRole="button"
                                accessibilityLabel={t(`${K}.activity.prevPage`)}
                                testID="earnings-prev"
                            >
                                <ChevronLeft size={20} color="#0047AB" />
                            </TouchableOpacity>
                            <Text className="font-outfit-semibold" style={{ ...TYPE.helper, color: '#4B5563' }}>
                                {t(`${K}.activity.pageRange`, { from: current * PAGE_SIZE + 1, to: Math.min((current + 1) * PAGE_SIZE, rows.length), total: rows.length })}
                            </Text>
                            <TouchableOpacity
                                onPress={() => go(current + 1)}
                                disabled={current >= pageCount - 1}
                                className="w-11 h-11 rounded-full items-center justify-center bg-white border"
                                style={{ borderColor: '#BFD3F5', opacity: current >= pageCount - 1 ? 0.4 : 1 }}
                                accessibilityRole="button"
                                accessibilityLabel={t(`${K}.activity.nextPage`)}
                                testID="earnings-next"
                            >
                                <ChevronRight size={20} color="#0047AB" />
                            </TouchableOpacity>
                        </View>
                    )}
                </>
            )}

                </>
            ) : null}
        </ScrollView>
    );
}
