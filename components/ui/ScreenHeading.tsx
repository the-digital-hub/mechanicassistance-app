import React from 'react';
import { Text, View } from 'react-native';

import { TYPE } from '@/lib/ui/type';

/**
 * How a main screen starts: a light-blue badge with a dot (what this is, in capitals), the big title under it and a line that says what
 * the screen is for. The same as the Dashboard, Appointments and Profile.
 */
export function ScreenHeading({ badge, title, subtitle }: { badge: string; title: string; subtitle?: string }) {
    return (
        <View style={{ marginTop: 14, marginBottom: 16 }}>
            <View className="flex-row items-center gap-1.5 mb-4 px-2.5 py-1 rounded-full" style={{ backgroundColor: '#E9F1FF', alignSelf: 'flex-start' }}>
                <View className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: '#0047AB' }} />
                <Text className="text-blue-600 font-outfit-semibold text-xs tracking-widest">{badge}</Text>
            </View>
            <Text className="text-gray-900 font-outfit-medium mb-3" style={TYPE.screenTitle}>{title}</Text>
            {subtitle ? <Text className="text-gray-500 font-outfit-regular text-base">{subtitle}</Text> : null}
        </View>
    );
}
