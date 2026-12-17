import type { LucideIcon } from 'lucide-react-native';
import React from 'react';
import { Text, View } from 'react-native';

/** One line of a request's card in the technician's feed: its icon in a tile, a small label over the value. */
export function CardRow({ icon: Icon, label, children, last, testID, compact }: { icon: LucideIcon; label: string; children: React.ReactNode; last?: boolean; testID?: string; /** A shorter row (less padding, a smaller tile) for cards that carry many of them. */ compact?: boolean }) {
    return (
        <View className={`flex-row items-center px-5 ${compact ? 'py-3' : 'py-4'} ${last ? '' : 'border-b border-gray-100'}`} testID={testID}>
            <View className={`${compact ? 'w-10 h-10' : 'w-11 h-11'} rounded-xl justify-center items-center mr-4`} style={{ backgroundColor: '#E9F1FF' }}>
                <Icon size={compact ? 18 : 20} color="#0047AB" />
            </View>
            <View className="flex-1">
                <Text className="font-outfit-semibold text-xs tracking-widest text-[#6B7490] mb-0.5">{label}</Text>
                {children}
            </View>
        </View>
    );
}
