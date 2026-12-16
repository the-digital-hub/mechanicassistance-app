import { ShieldCheck } from 'lucide-react-native';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { TYPE } from '@/lib/ui/type';

export interface VerificationDetailsProps {
    /** ISO date the check was approved. */
    verifiedAt?: string | null;
    /** Name as read from the identity document. */
    verifiedName?: string | null;
    /** Face-match score, 0-100. */
    matchScore?: number | null;
    /** A warning the check raised even though it was approved. */
    warning?: string | null;
    accountName?: string | null;
    phone?: string | null;
    email?: string | null;
}

/** "+13054299538" -> "+1 (305) 429-9538"; anything else is shown as it came. */
export function formatPhone(value?: string | null): string | null {
    if (!value) return null;
    const digits = value.replace(/\D/g, '');
    const national = digits.length === 11 && digits.startsWith('1') ? digits.slice(1) : digits.length === 10 ? digits : null;
    return national ? `+1 (${national.slice(0, 3)}) ${national.slice(3, 6)}-${national.slice(6)}` : value;
}

/** The score as a whole percent, or null when it is missing or out of range. */
export function matchPercent(score?: number | null): string | null {
    if (typeof score !== 'number' || !Number.isFinite(score) || score < 0 || score > 100) return null;
    return `${Math.round(score)}%`;
}

/** What the verified identity is made of, read-only: when it was approved, the name on the ID, how well the face matched, and who the account is. */
export function VerificationDetails({ verifiedAt, verifiedName, matchScore, warning, accountName, phone, email }: VerificationDetailsProps) {
    const { t, i18n } = useTranslation();
    const date = verifiedAt && !Number.isNaN(new Date(verifiedAt).getTime())
        ? new Date(verifiedAt).toLocaleString(i18n.language, { year: 'numeric', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' })
        : null;
    const rows: [string, string | null | undefined][] = [
        [t('verification.detailsVerifiedOn'), date],
        [t('verification.detailsNameOnId'), verifiedName],
        [t('verification.detailsFaceMatch'), matchPercent(matchScore)],
        [t('verification.detailsMethod'), t('verification.detailsMethodValue')],
        [t('verification.detailsAccountName'), accountName],
        [t('verification.detailsPhone'), formatPhone(phone)],
        [t('verification.detailsEmail'), email],
        [t('verification.detailsNotice'), warning],
    ];
    const shown = rows.filter(([, value]) => !!value);
    return (
        <View style={{ backgroundColor: '#FFFFFF', borderRadius: 18, borderWidth: 1, borderColor: '#E4E9F2', paddingVertical: 6 }} testID="verification-details">
            <View className="flex-row items-center" style={{ gap: 8, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 6 }}>
                <ShieldCheck size={16} color="#1E56E3" />
                <Text className="font-outfit-bold" style={{ fontSize: 13, letterSpacing: 0.6, textTransform: 'uppercase', color: '#6B7490' }}>{t('verification.detailsTitle')}</Text>
            </View>
            {shown.map(([label, value]) => (
                <View key={label} style={{ paddingHorizontal: 16, paddingVertical: 10, borderTopWidth: 1, borderTopColor: '#EEF1F6' }}>
                    <Text className="font-outfit-regular" style={{ ...TYPE.helper, color: '#6B7490' }}>{label}</Text>
                    <Text className="font-outfit-bold" style={{ fontSize: 16, color: '#0B1530', marginTop: 2 }}>{value}</Text>
                </View>
            ))}
        </View>
    );
}
