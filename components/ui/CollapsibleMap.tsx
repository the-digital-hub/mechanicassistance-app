import { ChevronDown, ChevronUp, MapPin } from 'lucide-react-native';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, TouchableOpacity, View } from 'react-native';

import { FixedLocationMap } from '@/components/ui/FixedLocationMap';

/**
 * The zone of a request in a feed card, closed by default: one small tappable badge ("Show area on map") that opens the map right there.
 * The map is only mounted once opened, so a long feed doesn't load one map per card and scrolls shorter.
 */
export function CollapsibleMap({ latitude, longitude, seed, flush }: { latitude: number; longitude: number; seed: string; /** The badge sits at the card's left padding, instead of under the text of a row with an icon tile. */ flush?: boolean }) {
    const { t } = useTranslation();
    const [open, setOpen] = useState(false);
    const Chevron = open ? ChevronUp : ChevronDown;
    return (
        <View className="px-5 pb-1">
            <TouchableOpacity
                onPress={() => setOpen((v) => !v)}
                activeOpacity={0.8}
                accessibilityRole="button"
                accessibilityState={{ expanded: open }}
                testID="card-map-toggle"
                className="flex-row items-center self-start"
                style={{ gap: 6, minHeight: 36, paddingHorizontal: 12, borderRadius: 100, backgroundColor: '#EAF1FF', marginLeft: flush ? 0 : 53 }}
            >
                <MapPin size={16} color="#1E56E3" />
                <Text className="font-outfit-semibold" style={{ fontSize: 14, color: '#1E56E3' }}>{t(open ? 'requestDetail.hideMap' : 'requestDetail.showMap')}</Text>
                <Chevron size={16} color="#1E56E3" />
            </TouchableOpacity>
            {open ? (
                <View style={{ marginTop: 8 }}>
                    <FixedLocationMap latitude={latitude} longitude={longitude} approximate seed={seed} height={110} />
                </View>
            ) : null}
        </View>
    );
}
