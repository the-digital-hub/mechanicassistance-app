import { CheckCircle2 } from 'lucide-react-native';
import React from 'react';
import { Image, Text, View } from 'react-native';

import { OS } from '@/components/on-site/ui';

// A receipt drawn as a paper ticket: white, the brand on top, the lines of the service one under the other as
// "label ........ value", dashed cuts between its parts with the notches of a torn ticket, and the total last.

export interface TicketRow {
    key: string;
    label: string;
    /** The text on the right. Ignored when `node` is given. */
    value?: string;
    /** Something other than text on the right (the stars of a rating). */
    node?: React.ReactNode;
    /** A refund or anything taken off: drawn in red. */
    danger?: boolean;
}

export interface TicketSection {
    key: string;
    title?: string;
    rows: TicketRow[];
    /** A short explanation under the rows. */
    note?: string;
}

const PAPER = '#FFFFFF';
const INK = OS.text;

/** The dashed cut between two parts of the ticket, with a notch on each side (the page colour shows through). */
function Cut() {
    return (
        <View style={{ height: 20, justifyContent: 'center' }}>
            <View style={{ borderTopWidth: 1.5, borderColor: '#D5DCEB', borderStyle: 'dashed', marginHorizontal: 18 }} />
            <View style={{ position: 'absolute', left: -11, top: 0, width: 20, height: 20, borderRadius: 10, backgroundColor: OS.page }} />
            <View style={{ position: 'absolute', right: -11, top: 0, width: 20, height: 20, borderRadius: 10, backgroundColor: OS.page }} />
        </View>
    );
}

function Line({ row }: { row: TicketRow }) {
    return (
        <View className="flex-row items-start" style={{ gap: 16, paddingVertical: 7 }}>
            <Text className="font-outfit-medium" style={{ flex: 1, fontSize: 15, lineHeight: 21, color: OS.muted }}>{row.label}</Text>
            <View style={{ flex: 1.1, alignItems: 'flex-end' }}>
                {row.node ?? (
                    <Text className="font-outfit-bold" style={{ fontSize: 15, lineHeight: 21, textAlign: 'right', color: row.danger ? OS.red : INK }}>{row.value}</Text>
                )}
            </View>
        </View>
    );
}

export function TicketReceipt({
    brandLabel,
    title,
    refCode,
    dateLabel,
    sections,
    totalLabel,
    totalValue,
    statusLabel,
    statusOk,
    footer,
}: {
    brandLabel: string;
    title: string;
    refCode?: string;
    dateLabel?: string;
    sections: TicketSection[];
    totalLabel: string;
    totalValue: string;
    /** The stamp next to the total: "Paid out", "Pending"… */
    statusLabel?: string;
    statusOk?: boolean;
    footer?: string;
}) {
    return (
        <View
            style={{
                marginHorizontal: 16,
                marginTop: 14,
                backgroundColor: PAPER,
                borderRadius: 22,
                borderWidth: 1,
                borderColor: OS.borderSoft,
                shadowColor: '#0E2F8A',
                shadowOffset: { width: 0, height: 6 },
                shadowOpacity: 0.08,
                shadowRadius: 18,
                elevation: 3,
                paddingTop: 24,
            }}
        >
            {/* The brand, the kind of document and when and which one. */}
            <View className="items-center" style={{ paddingHorizontal: 20 }}>
                <Image source={require('@/assets/images/brand_ring_color.png')} style={{ width: 52, height: 52 }} resizeMode="contain" />
                <Image source={require('@/assets/images/brand_wordmark_color.png')} style={{ width: 200, height: 11, marginTop: 12 }} resizeMode="contain" accessibilityLabel={brandLabel} />
                <Text className="font-outfit-bold uppercase" style={{ fontSize: 12, letterSpacing: 2, color: OS.mutedLight, marginTop: 14 }}>{title}</Text>
                {dateLabel ? <Text className="font-outfit-medium" style={{ fontSize: 15, lineHeight: 21, color: OS.muted, marginTop: 4 }}>{dateLabel}</Text> : null}
                {refCode ? (
                    <Text className="font-outfit-bold" style={{ fontSize: 16, letterSpacing: 1.5, color: INK, marginTop: 4, fontVariant: ['tabular-nums'] }}>{refCode}</Text>
                ) : null}
            </View>

            {sections.map((s) => (
                <View key={s.key}>
                    <View style={{ marginTop: 14 }}><Cut /></View>
                    <View style={{ paddingHorizontal: 20, paddingTop: 4, paddingBottom: 2 }}>
                        {s.title ? <Text className="font-outfit-bold uppercase" style={{ fontSize: 12, letterSpacing: 1.4, color: OS.blue, marginBottom: 4 }}>{s.title}</Text> : null}
                        {s.rows.map((r) => <Line key={r.key} row={r} />)}
                        {s.note ? <Text className="font-outfit-regular" style={{ fontSize: 14, lineHeight: 20, color: OS.muted, marginTop: 4 }}>{s.note}</Text> : null}
                    </View>
                </View>
            ))}

            {/* The total, last and big, on its own soft band like the amount at the bottom of a till receipt. */}
            <View style={{ marginTop: 14 }}><Cut /></View>
            <View style={{ paddingHorizontal: 20, paddingTop: 4, paddingBottom: 22 }}>
                <View className="flex-row items-center justify-between" style={{ gap: 12 }}>
                    <Text className="font-outfit-bold uppercase" style={{ fontSize: 14, letterSpacing: 1.2, color: INK }}>{totalLabel}</Text>
                    {statusLabel ? (
                        <View className="flex-row items-center" style={{ gap: 5, paddingHorizontal: 12, paddingVertical: 5, borderRadius: 999, backgroundColor: statusOk ? OS.greenSoft : OS.blueSoft }}>
                            {statusOk ? <CheckCircle2 size={14} color={OS.greenDark} /> : null}
                            <Text className="font-outfit-bold" style={{ fontSize: 13, color: statusOk ? OS.greenDark : OS.blue }}>{statusLabel}</Text>
                        </View>
                    ) : null}
                </View>
                <Text className="font-outfit-bold" style={{ fontSize: 40, lineHeight: 46, letterSpacing: -1, color: OS.blue, marginTop: 6 }}>{totalValue}</Text>
                {footer ? <Text className="font-outfit-regular text-center" style={{ fontSize: 14, lineHeight: 20, color: OS.muted, marginTop: 14 }}>{footer}</Text> : null}
            </View>
        </View>
    );
}
