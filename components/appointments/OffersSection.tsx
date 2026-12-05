import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { AppointmentCard } from '@/components/ui/AppointmentCard';
import { RequestFilterChips } from '@/components/dashboard/OwnerHomeBlocks';
import type { Appointment } from '@/context/AppointmentsContext';
import { groupRequests, type RequestGroup } from '@/lib/dashboard/requestGroups';

/**
 * The assistances still in their offer period, pinned above the list: they are held for a limited time, so they come first, in their own
 * heading with a count and the cards (each with its clock), whatever else is filtered below.
 */
export function OffersSection({ appointments, isMechanic, onCancel }: {
    appointments: Appointment[];
    isMechanic: boolean;
    onCancel: (id: string) => void;
}) {
    const { t } = useTranslation();
    // The owner's offers split the same way as the dashboard's "Your active requests": All, Quotes, Searching.
    const [filter, setFilter] = useState<RequestGroup | 'all'>('all');
    const groups = groupRequests(appointments);
    const shown: RequestGroup | 'all' = filter === 'all' || groups.some((g) => g.group === filter) ? filter : 'all';
    const list = isMechanic || shown === 'all' ? appointments : (groups.find((g) => g.group === shown)?.items ?? appointments);
    if (appointments.length === 0) return null;
    return (
        // No box around the cards (a card inside a card): the heading is a plain title with its count, like the dashboard's, and the offers are cards like the rest of the list.
        <View style={{ marginHorizontal: 20, marginBottom: 6, gap: 14 }} testID="offers-section">
            <View>
                <View className="flex-row items-center" style={{ gap: 8 }}>
                    <Text className="font-outfit-bold" style={{ fontSize: 20, lineHeight: 26, letterSpacing: -0.3, color: '#0B1530' }}>{t('appointments.filters.offersTitle')}</Text>
                    <View className="items-center justify-center" style={{ minWidth: 24, height: 24, paddingHorizontal: 7, borderRadius: 12, backgroundColor: '#E3ECFD' }} testID="offers-count">
                        <Text className="font-outfit-bold" style={{ fontSize: 13, lineHeight: 16, color: '#1E56E3' }}>{appointments.length}</Text>
                    </View>
                </View>
                <Text className="font-outfit-regular" style={{ fontSize: 14, lineHeight: 20, color: '#6B7490' }}>
                    {t(isMechanic ? 'appointments.filters.offersSubMechanic' : 'appointments.filters.offersSubOwner')}
                </Text>
            </View>
            {!isMechanic && groups.length > 1 ? (
                <View style={{ marginBottom: -2 }}>
                    <RequestFilterChips
                        selected={shown}
                        onSelect={setFilter}
                        chips={[
                            { id: 'all' as const, label: t('dashboard.user.requestGroups.all'), count: appointments.length },
                            ...groups.map((g) => ({ id: g.group, label: t(`dashboard.user.requestGroups.${g.group}`), count: g.items.length })),
                        ]}
                    />
                </View>
            ) : null}
            {list.map((a) => (
                <AppointmentCard key={a.id} appointment={a} onCancel={onCancel} />
            ))}
        </View>
    );
}
