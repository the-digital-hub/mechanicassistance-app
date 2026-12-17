import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import React from 'react';
import { ActivityIndicator, Text, TouchableOpacity, View } from 'react-native';

import { TYPE } from '@/lib/ui/type';

/**
 * Previous / next with the range between them: round white buttons with a blue edge. The look of the technician's earnings pager;
 * `loading` shows a spinner on "next" (more being fetched), `rangeText` is already worded by the caller.
 */
export function PagerRow({ rangeText, canPrev, canNext, loading, onPrev, onNext, prevLabel, nextLabel, testID }: {
    rangeText: string;
    canPrev: boolean;
    canNext: boolean;
    loading?: boolean;
    onPrev: () => void;
    onNext: () => void;
    prevLabel: string;
    nextLabel: string;
    testID?: string;
}) {
    return (
        <View className="flex-row items-center justify-between mt-3 mb-2" testID={testID}>
            <TouchableOpacity
                onPress={onPrev}
                disabled={!canPrev}
                className="w-11 h-11 rounded-full items-center justify-center bg-white border"
                style={{ borderColor: '#BFD3F5', opacity: canPrev ? 1 : 0.4 }}
                accessibilityRole="button"
                accessibilityLabel={prevLabel}
                testID={testID ? `${testID}-prev` : undefined}
            >
                <ChevronLeft size={20} color="#0047AB" />
            </TouchableOpacity>
            <Text className="font-outfit-semibold" style={{ ...TYPE.helper, color: '#4B5563' }}>{rangeText}</Text>
            <TouchableOpacity
                onPress={onNext}
                disabled={!canNext || loading}
                className="w-11 h-11 rounded-full items-center justify-center bg-white border"
                style={{ borderColor: '#BFD3F5', opacity: canNext ? 1 : 0.4 }}
                accessibilityRole="button"
                accessibilityLabel={nextLabel}
                testID={testID ? `${testID}-next` : undefined}
            >
                {loading ? <ActivityIndicator color="#0047AB" /> : <ChevronRight size={20} color="#0047AB" />}
            </TouchableOpacity>
        </View>
    );
}
