import { Radar } from 'lucide-react-native';
import React from 'react';
import { Text, View } from 'react-native';

import { ListeningChip } from '@/components/towing/ListeningChip';
import { EmptyStateIcon } from '@/components/ui/EmptyStateIcon';
import { TYPE } from '@/lib/ui/type';

// Same subtle shadow as the technician's dashboard cards (MechanicHomeBlocks), so every card on a dashboard reads the same.
const CARD = {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#EEF2FA',
    shadowColor: '#0E2F8A',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 3,
} as const;

type Props = {
    title: string;
    body: string;
    /** The green "Listening for new requests" pill: given while the provider is available, left out when it is not. */
    listeningLabel?: string | null;
    testID?: string;
};

/**
 * "New requests" with nothing in it, in a compact card: the rounded radar icon on the left, and beside it what it means and (while available)
 * that the app is listening. Half the height of the full-screen empty state. The technician, tow and locksmith dashboards share it.
 */
export function EmptyRequestsCard({ title, body, listeningLabel, testID }: Props) {
    return (
        <View style={{ ...CARD, flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 16, paddingHorizontal: 16 }} testID={testID}>
            <EmptyStateIcon icon={Radar} size={76} flat />
            <View style={{ flex: 1, minWidth: 0 }}>
                <Text className="font-outfit-bold" style={{ ...TYPE.cardTitle, color: '#0B1530' }}>{title}</Text>
                <Text className="font-outfit-regular" style={{ ...TYPE.helper, color: '#4A5470', marginTop: 2 }}>{body}</Text>
                {listeningLabel ? <ListeningChip label={listeningLabel} compact /> : null}
            </View>
        </View>
    );
}
