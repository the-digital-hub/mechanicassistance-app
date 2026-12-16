import { Radar } from 'lucide-react-native';
import React from 'react';
import { Text, View } from 'react-native';

import { ListeningChip } from '@/components/towing/ListeningChip';
import { EmptyStateIcon } from '@/components/ui/EmptyStateIcon';
import { TYPE } from '@/lib/ui/type';

const CARD = { backgroundColor: '#FFFFFF', borderRadius: 20, borderWidth: 1, borderColor: '#E4EAF5' };

type Props = {
    title: string;
    body: string;
    /** The green "Listening for new requests" pill: given while the provider is available, left out when it is not. */
    listeningLabel?: string | null;
    testID?: string;
};

/** "New requests" with nothing in it, in a card: the rounded radar icon, what it means and (while available) that the app is listening. The tow and the technician dashboards share it. */
export function EmptyRequestsCard({ title, body, listeningLabel, testID }: Props) {
    return (
        <View style={{ ...CARD, paddingTop: 28, paddingBottom: 24, paddingHorizontal: 20, alignItems: 'center' }} testID={testID}>
            <EmptyStateIcon icon={Radar} />
            <Text className="font-outfit-bold text-center" style={{ ...TYPE.cardTitle, fontSize: 20, lineHeight: 26, color: '#0B1530', marginTop: 20 }}>{title}</Text>
            <Text className="font-outfit-regular text-center" style={{ fontSize: 15, lineHeight: 22, color: '#4A5470', marginTop: 8, maxWidth: 300 }}>{body}</Text>
            {listeningLabel ? <ListeningChip label={listeningLabel} /> : null}
        </View>
    );
}
