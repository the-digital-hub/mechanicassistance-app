import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Image, Text, View } from 'react-native';

import { OS } from '@/components/on-site/ui';

/**
 * Who the owner is rating: the person's photo and name and, when that person did the job on behalf of a company (a tow company, a locksmith
 * company), the company's name under it, so the review says both who came and through whom.
 */
export function ProviderIdentity({ name, photo, company, subtitle }: { name: string; photo?: string | null; company?: string | null; subtitle?: string }) {
    const { t } = useTranslation();
    return (
        <View className="items-center" testID="provider-identity">
            {photo ? (
                <Image source={{ uri: photo }} style={{ width: 64, height: 64, borderRadius: 32 }} />
            ) : (
                <View className="items-center justify-center" style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: OS.blueSoft }}>
                    <Ionicons name="person" size={28} color={OS.blue} />
                </View>
            )}
            <Text className="font-outfit-bold text-[17px] mt-2.5" style={{ color: OS.text }}>{name}</Text>
            {company ? (
                <View className="flex-row items-center mt-1" style={{ gap: 6 }} testID="provider-company">
                    <Ionicons name="business-outline" size={15} color={OS.blueDark} />
                    <Text className="font-outfit-semibold text-[13px]" style={{ color: OS.blueDark }}>{t('appointments.ownerReview.onBehalfOf', { company })}</Text>
                </View>
            ) : null}
            {subtitle ? <Text className="font-outfit-regular text-[13px] mt-1" style={{ color: OS.muted }}>{subtitle}</Text> : null}
        </View>
    );
}
