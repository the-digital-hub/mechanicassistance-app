import { Check, ChevronDown, ListFilter, type LucideIcon } from 'lucide-react-native';
import React, { useState } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';

import { OwnerSheet } from '@/components/dashboard/OwnerHomeBlocks';
import { TYPE } from '@/lib/ui/type';

const C = { blue: '#1E56E3', blueSofter: '#F4F8FF', text: '#0B1530', muted: '#6B7490', border: '#E4EAF5' };

export interface WalletRoleOption<T extends string> {
    id: T;
    label: string;
    description: string;
    icon: LucideIcon;
}

/**
 * The wallet's filter by role, as one small chip with the role being shown: the wallet opens on the role the account is working as, and the
 * chip opens a sheet to look at another or at all of them. Not a row of tabs: the roles are not what the screen is about, the earnings are.
 */
export function WalletRoleFilter<T extends string>({ options, value, onChange, title, testIDPrefix = 'wallet-role' }: {
    options: WalletRoleOption<T>[];
    value: T;
    onChange: (id: T) => void;
    /** The sheet's title ("Show earnings from"). */
    title: string;
    testIDPrefix?: string;
}) {
    const [open, setOpen] = useState(false);
    const current = options.find((o) => o.id === value) ?? options[0];
    const CurrentIcon = current?.icon ?? ListFilter;
    return (
        <>
            <View className="flex-row" style={{ marginBottom: 16 }}>
                <TouchableOpacity
                    onPress={() => setOpen(true)}
                    activeOpacity={0.8}
                    accessibilityRole="button"
                    accessibilityLabel={`${title}: ${current?.label ?? ''}`}
                    testID={`${testIDPrefix}-filter`}
                    className="flex-row items-center"
                    style={{ gap: 8, minHeight: 44, paddingLeft: 12, paddingRight: 12, borderRadius: 999, backgroundColor: '#EEF2FA' }}
                >
                    <CurrentIcon size={18} color={C.blue} />
                    <Text className="font-outfit-bold" style={{ fontSize: 15, lineHeight: 20, color: C.text }} numberOfLines={1}>{current?.label}</Text>
                    <ChevronDown size={16} color={C.muted} />
                </TouchableOpacity>
            </View>

            <OwnerSheet visible={open} title={title} onClose={() => setOpen(false)}>
                <View style={{ gap: 10 }} testID={`${testIDPrefix}-sheet`}>
                    {options.map((o) => {
                        const on = o.id === value;
                        const Icon = o.icon;
                        return (
                            <TouchableOpacity
                                key={o.id}
                                onPress={() => { onChange(o.id); setOpen(false); }}
                                activeOpacity={0.8}
                                accessibilityRole="radio"
                                accessibilityState={{ selected: on }}
                                testID={`${testIDPrefix}-${o.id}`}
                                className="flex-row items-center"
                                style={{ gap: 12, paddingVertical: 14, paddingHorizontal: 14, borderRadius: 16, backgroundColor: on ? C.blueSofter : '#FFFFFF', borderWidth: on ? 1.5 : 1, borderColor: on ? C.blue : C.border }}
                            >
                                <View className="items-center justify-center" style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: '#E9F1FF' }}>
                                    <Icon size={20} color={C.blue} />
                                </View>
                                <View className="flex-1">
                                    <Text className="font-outfit-bold" style={{ ...TYPE.question, color: C.text }}>{o.label}</Text>
                                    <Text className="font-outfit-regular" style={{ ...TYPE.helper, color: C.muted, marginTop: 2 }}>{o.description}</Text>
                                </View>
                                <View className="items-center justify-center" style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: on ? C.blue : 'transparent', borderWidth: on ? 0 : 1.5, borderColor: '#CBD3E6' }}>
                                    {on ? <Check size={14} color="#FFFFFF" strokeWidth={3} /> : null}
                                </View>
                            </TouchableOpacity>
                        );
                    })}
                </View>
            </OwnerSheet>
        </>
    );
}
